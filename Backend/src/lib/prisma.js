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

/**
 * Returns a case-insensitive Prisma string filter compatible with both SQLite and PostgreSQL.
 */
export function containsFilter(value) {
  const isPostgres = (process.env.DATABASE_URL || '').startsWith('postgres');
  return isPostgres
    ? { contains: String(value), mode: 'insensitive' }
    : { contains: String(value) };
}

/**
 * Returns a case-insensitive exact match filter compatible with both SQLite and PostgreSQL.
 */
export function equalsFilter(value) {
  const normalized = String(value).trim();
  const isPostgres = (process.env.DATABASE_URL || '').startsWith('postgres');
  return isPostgres
    ? { equals: normalized, mode: 'insensitive' }
    : normalized.toLowerCase();
}
