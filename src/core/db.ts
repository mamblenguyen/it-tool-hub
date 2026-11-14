import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";
import { databaseUrl, pgConfig } from "@/core/db-config";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function create() {
  const url = databaseUrl();
  // `next build` imports route modules without a database; at runtime a missing URL is a configuration error.
  if (!url && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env (local) or connect a database in the hosting dashboard.");
  }
  return new PrismaClient({ adapter: new PrismaPg(pgConfig(url)) });
}

/**
 * In dev the client is cached across hot reloads; after `prisma generate` the cached one may lack new models or new
 * columns (a JSON column then silently reads as undefined). A regenerated client module is a new class, so `instanceof`
 * catches column changes too.
 */
function isCurrent(client: PrismaClient) {
  return client instanceof PrismaClient && Object.values(Prisma.ModelName).every((m) => (client as unknown as Record<string, unknown>)[m.charAt(0).toLowerCase() + m.slice(1)]);
}

const cached = globalForPrisma.prisma;
export const db = cached && isCurrent(cached) ? cached : create();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
