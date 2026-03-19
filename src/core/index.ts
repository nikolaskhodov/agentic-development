// core.ts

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
  qrHash?: string; // Required from coordinator if isApproved is true
}

export interface ScanDTO {
  eventId: string;
  qrHash: string;
}

// --- Core Business Functions (To be implemented by Executor Agent) ---

export async function createEvent(payload: CreateEventDTO): Promise<Event> {
  // TODO: Implement Prisma logic
  throw new Error("Not implemented");
}

export async function createCheckoutIntent(
  payload: CheckoutDTO,
): Promise<{ transactionId: string; spaydString: string; expiresAt: Date }> {
  // TODO: Implement Prisma logic (Check capacity, create pending transaction, generate SPAYD)
  throw new Error("Not implemented");
}

export async function resolveManualPayment(
  payload: ResolutionDTO,
): Promise<Ticket | null> {
  // TODO: Implement Prisma logic (Validate ownership, update transaction, mint ticket, update ledger)
  throw new Error("Not implemented");
}

export async function scanTicket(
  payload: ScanDTO,
): Promise<"OK" | "ALREADY_CHECKED_IN" | "INVALID"> {
  // TODO: Implement Prisma logic (Look up ticket, update status to CHECKED_IN)
  throw new Error("Not implemented");
}

export async function releaseExpiredReservations(): Promise<{
  releasedCount: number;
}> {
  // TODO: Implement Prisma logic (Find PENDING transactions past expiresAt, set to EXPIRED)
  throw new Error("Not implemented");
}
