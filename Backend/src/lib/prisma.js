import { PrismaClient } from '@prisma/client';

/**
 * Shared Prisma client instance across the backend.
 * In development/tests, reuse a global reference to avoid excess connections.
 */
const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__campusPrisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__campusPrisma = prisma;
}
