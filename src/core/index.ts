// core.ts
import { prisma } from './prisma';

// --- Domain Models (Simplified for Contract) ---
export interface Event {
  id: string;
  organizerTelegramId: string;
  title: string;
  priceCzk: number;
  capacity: number;
  createdAt: Date;
}

export interface Ticket {
  id: string;
  eventId: string;
  buyerTelegramId: string;
  qrHash: string;
  status: "ISSUED" | "CHECKED_IN";
}

export interface Transaction {
  id: string;
  eventId: string;
  buyerTelegramId: string;
  status: "PENDING" | "COMPLETED" | "REJECTED" | "EXPIRED";
  expiresAt: Date;
}

// --- Data Transfer Objects (DTOs) ---
export interface CreateEventDTO {
  organizerTelegramId: string;
  iban: string;
  title: string;
  priceCzk: number;
  capacity: number;
}

export interface CheckoutDTO {
  eventId: string;
  buyerTelegramId: string;
}

export interface ResolutionDTO {
  transactionId: string;
  organizerTelegramId: string;
  isApproved: boolean;
  qrHash?: string;
}

export interface ScanDTO {
  eventId: string;
  qrHash: string;
}

// --- Core Business Functions ---

export async function createEvent(payload: CreateEventDTO): Promise<Event> {
  await prisma.organizerProfile.upsert({
    where: { telegramId: payload.organizerTelegramId },
    update: { iban: payload.iban },
    create: { telegramId: payload.organizerTelegramId, iban: payload.iban },
  });

  const event = await prisma.event.create({
    data: {
      organizerId: payload.organizerTelegramId,
      title: payload.title,
      priceCzk: payload.priceCzk,
      capacity: payload.capacity,
    },
  });

  return {
    id: event.id,
    organizerTelegramId: event.organizerId,
    title: event.title,
    priceCzk: event.priceCzk,
    capacity: event.capacity,
    createdAt: event.createdAt,
  };
}

export async function createCheckoutIntent(
  payload: CheckoutDTO,
): Promise<{ transactionId: string; spaydString: string; expiresAt: Date }> {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.findUniqueOrThrow({
      where: { id: payload.eventId },
      include: { organizer: true },
    });

    // Count completed/pending transactions (reservations + paid tickets)
    const reservedCount = await tx.transaction.count({
      where: {
        eventId: payload.eventId,
        status: { in: ['COMPLETED', 'PENDING'] },
      },
    });

    if (reservedCount >= event.capacity) {
      throw new Error('Event has reached full capacity');
    }

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const txn = await tx.transaction.create({
      data: {
        eventId: payload.eventId,
        buyerTelegramId: payload.buyerTelegramId,
        status: 'PENDING',
        expiresAt,
      },
    });

    const spaydString = `SPD*1.0*ACC:${event.organizer.iban}*AM:${event.priceCzk.toFixed(2)}*CC:CZK*MSG:EventFlow Ticket`;

    return {
      transactionId: txn.id,
      spaydString,
      expiresAt,
    };
  });
}

export async function resolveManualPayment(
  payload: ResolutionDTO,
): Promise<Ticket | null> {
  if (!payload.isApproved) {
    await prisma.transaction.update({
      where: { id: payload.transactionId },
      data: { status: 'REJECTED' },
    });
    return null;
  }

  if (!payload.qrHash) {
    throw new Error('qrHash is required when approving a payment');
  }

  return prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.findUniqueOrThrow({
      where: { id: payload.transactionId },
      include: {
        event: {
          include: { organizer: true },
        },
      },
    });

    await tx.transaction.update({
      where: { id: payload.transactionId },
      data: { status: 'COMPLETED' },
    });

    const ticket = await tx.ticket.create({
      data: {
        eventId: transaction.eventId,
        buyerTelegramId: transaction.buyerTelegramId,
        qrHash: payload.qrHash!,
        status: 'ISSUED',
      },
    });

    const fee = (transaction.event.priceCzk * 0.05) + 12;

    await tx.organizerProfile.update({
      where: { telegramId: transaction.event.organizerId },
      data: { ledgerDebt: { increment: fee } },
    });

    return {
      id: ticket.id,
      eventId: ticket.eventId,
      buyerTelegramId: ticket.buyerTelegramId,
      qrHash: ticket.qrHash,
      status: ticket.status as "ISSUED" | "CHECKED_IN",
    };
  });
}

export async function scanTicket(
  payload: ScanDTO,
): Promise<"OK" | "ALREADY_CHECKED_IN" | "INVALID"> {
  const ticket = await prisma.ticket.findFirst({
    where: {
      qrHash: payload.qrHash,
      eventId: payload.eventId,
    },
  });

  if (!ticket) {
    return 'INVALID';
  }

  if (ticket.status === 'CHECKED_IN') {
    return 'ALREADY_CHECKED_IN';
  }

  await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: 'CHECKED_IN' },
  });

  return 'OK';
}

export async function releaseExpiredReservations(): Promise<{
  releasedCount: number;
}> {
  const result = await prisma.transaction.updateMany({
    where: {
      status: 'PENDING',
      expiresAt: { lt: new Date() },
    },
    data: { status: 'EXPIRED' },
  });

  return { releasedCount: result.count };
}
