import { afterEach, describe, expect, it } from "vitest";
import { databaseUrl, pgConfig } from "@/core/db-config";

const saved = { ...process.env };
const env = (v: Record<string, string>) => v as unknown as NodeJS.ProcessEnv;
afterEach(() => {
  process.env = { ...saved };
});

describe("databaseUrl", () => {
  it("prefers DATABASE_URL and falls back to POSTGRES_URL (set by Vercel's Postgres integrations)", () => {
    expect(databaseUrl(env({ DATABASE_URL: "postgresql://a@h/db", POSTGRES_URL: "postgresql://b@h/db" }))).toBe("postgresql://a@h/db");
    expect(databaseUrl(env({ POSTGRES_URL: "postgresql://b@h/db" }))).toBe("postgresql://b@h/db");
    expect(databaseUrl(env({}))).toBeUndefined();
    expect(databaseUrl(env({ DATABASE_URL: "" }))).toBeUndefined();
  });
});

describe("pgConfig", () => {
  it("passes the connection string through untouched (TLS settings live in it)", () => {
    const url = "postgresql://u:p%40ss@db.example.com/docs?sslmode=require";
    expect(pgConfig(url).connectionString).toBe(url);
  });

  it("keeps the connection pool small on Vercel and lets DATABASE_POOL_SIZE override it", () => {
    delete process.env.VERCEL;
    delete process.env.DATABASE_POOL_SIZE;
    expect(pgConfig("postgresql://u@h/db").max).toBe(10);
    process.env.VERCEL = "1";
    expect(pgConfig("postgresql://u@h/db").max).toBe(3);
    process.env.DATABASE_POOL_SIZE = "7";
    expect(pgConfig("postgresql://u@h/db").max).toBe(7);
  });

  it("sets a connect timeout", () => {
    expect(pgConfig("postgresql://u@h/db").connectionTimeoutMillis).toBeGreaterThan(0);
  });

  it("does not throw when no URL is configured (needed by `next build`)", () => {
    expect(() => pgConfig(undefined)).not.toThrow();
    expect(() => pgConfig("")).not.toThrow();
  });
});
