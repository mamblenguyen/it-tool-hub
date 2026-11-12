import type { PoolConfig } from "pg";

/**
 * The connection string the app uses. DATABASE_URL is the standard name; POSTGRES_URL is what Vercel's
 * Postgres integrations set, so either works without extra configuration.
 */
export function databaseUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return env.DATABASE_URL || env.POSTGRES_URL || undefined;
}

/**
 * Driver settings for node-postgres (shared by the app, the seed and the admin script).
 *
 * TLS is part of the connection string: hosted databases give you `...?sslmode=require`, which the driver understands.
 * Serverless: every function instance keeps its own pool, so the pool is small on Vercel (use the provider's
 * pooled connection string). Override the size with DATABASE_POOL_SIZE.
 */
export function pgConfig(rawUrl: string | undefined): PoolConfig & { max: number; connectionTimeoutMillis: number } {
  return {
    // The fallback only exists so that `next build` can import modules when no database is configured;
    // the app itself refuses to run without a URL (see lib/db.ts).
    connectionString: rawUrl || "postgresql://invalid@localhost:5432/invalid",
    max: Number(process.env.DATABASE_POOL_SIZE) || (process.env.VERCEL ? 3 : 10),
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  };
}
