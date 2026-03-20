export default async function globalTeardown() {
  const { PrismaClient } = await import('@prisma/client');
  const { PrismaLibSql } = await import('@prisma/adapter-libsql');
  const adapter = new PrismaLibSql({ url: 'file:./test.db' });
  const prisma = new PrismaClient({ adapter } as any);
  await prisma.$disconnect();
}
