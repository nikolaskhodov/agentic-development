import { execSync } from 'child_process';
import path from 'path';

export default async function globalSetup() {
  const rootDir = path.resolve(__dirname, '../../../');

  // Run migrations against test.db
  execSync('npx prisma migrate deploy', {
    cwd: rootDir,
    env: { ...process.env, DATABASE_URL: 'file:./test.db' },
    stdio: 'inherit',
  });

  // Import prisma AFTER setting env
  const { PrismaClient } = await import('@prisma/client');
  const { PrismaLibSql } = await import('@prisma/adapter-libsql');
  const adapter = new PrismaLibSql({ url: 'file:./test.db' });
  const prisma = new PrismaClient({ adapter } as any);

  try {
    // Clean up in reverse dependency order
    await prisma.ticket.deleteMany();
    await prisma.transaction.deleteMany();
    await prisma.event.deleteMany();
    await prisma.organizerProfile.deleteMany();

    // Seed OrganizerProfile
    await prisma.organizerProfile.create({
      data: {
        telegramId: 'org_123',
        iban: 'CZ1234567890',
        ledgerDebt: 0,
      },
    });

    // Seed Events
    await prisma.event.create({
      data: {
        id: 'evt_1',
        organizerId: 'org_123',
        title: 'Test Event',
        priceCzk: 500,
        capacity: 100,
        createdAt: new Date(),
      },
    });

    await prisma.event.create({
      data: {
        id: 'evt_full',
        organizerId: 'org_123',
        title: 'Full Event',
        priceCzk: 100,
        capacity: 1,
        createdAt: new Date(),
      },
    });

    // Create 1 COMPLETED transaction for evt_full so it appears full
    await prisma.transaction.create({
      data: {
        eventId: 'evt_full',
        buyerTelegramId: 'buyer_full',
        status: 'COMPLETED',
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    // Seed Transactions for evt_1
    await prisma.transaction.create({
      data: {
        id: 'txn_1',
        eventId: 'evt_1',
        buyerTelegramId: 'buyer_1',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    await prisma.transaction.create({
      data: {
        id: 'txn_2',
        eventId: 'evt_1',
        buyerTelegramId: 'buyer_2',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    await prisma.transaction.create({
      data: {
        id: 'txn_3',
        eventId: 'evt_1',
        buyerTelegramId: 'buyer_3',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    // Seed Tickets
    await prisma.ticket.create({
      data: {
        eventId: 'evt_1',
        buyerTelegramId: 'buyer_scan_valid',
        qrHash: 'valid_hash',
        status: 'ISSUED',
      },
    });

    await prisma.ticket.create({
      data: {
        eventId: 'evt_1',
        buyerTelegramId: 'buyer_scan_used',
        qrHash: 'used_hash',
        status: 'CHECKED_IN',
      },
    });

    console.log('Test database seeded successfully.');
  } finally {
    await prisma.$disconnect();
  }
}
