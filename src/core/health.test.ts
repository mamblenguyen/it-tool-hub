import { afterEach, describe, expect, it } from "vitest";
import { classifyDbError, isValidDatabaseUrl } from "@/core/health";
import { GET } from "@/app/api/health/route";

describe("classifyDbError", () => {
  it.each([
    [{ code: "ECONNREFUSED", message: "connect ECONNREFUSED 10.0.0.1:5432" }, "db_unreachable"],
    [{ message: "getaddrinfo ENOTFOUND db.example.com" }, "db_unreachable"],
    [{ message: "timeout exceeded when trying to connect" }, "db_unreachable"],
    [{ code: "28P01", message: 'password authentication failed for user "x"' }, "db_auth_failed"],
    [{ cause: { code: "28P01", message: "password authentication failed" } }, "db_auth_failed"],
    [{ code: "3D000", message: 'database "nope" does not exist' }, "db_unknown_database"],
    [{ message: "self-signed certificate in certificate chain" }, "db_tls_error"],
    [{ message: "no pg_hba.conf entry for host, no encryption" }, "db_tls_error"],
    [{ code: "P2021", message: "The table `public.Document` does not exist in the current database." }, "schema_not_migrated"],
    [{ code: "42P01", message: 'relation "User" does not exist' }, "schema_not_migrated"],
    [new Error("something else"), "unknown"],
    [null, "unknown"],
  ])("%j -> %s", (err, expected) => {
    expect(classifyDbError(err)).toBe(expected);
  });
});

describe("isValidDatabaseUrl", () => {
  it.each([
    "postgresql://docs:docs_dev_pw@localhost:5433/docsapi",
    "postgres://user:p%40ss%2Fw0rd@ep-cool-123.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
    "postgresql://u:p@ss@host/db",
  ])("accepts %s", (u) => expect(isValidDatabaseUrl(u)).toBe(true));

  it.each([
    "",
    "localhost:5432/docsapi",
    "mysql://u:p@host/db", // a MySQL URL must be rejected
    "postgresql://u:p@host",
    "postgresql://u:p@host/",
    "postgresql://@host/db",
    "postgresql://user:p#ss@host:5432/db",
    "postgresql://user:p@ss word@@host/db",
    "postgresql://u:p@host:99999/db",
  ])("rejects %j", (u) => expect(isValidDatabaseUrl(u)).toBe(false));
});

describe("GET /api/health", () => {
  const saved = { url: process.env.DATABASE_URL, pg: process.env.POSTGRES_URL };
  afterEach(() => {
    process.env.DATABASE_URL = saved.url;
    if (saved.pg === undefined) delete process.env.POSTGRES_URL;
    else process.env.POSTGRES_URL = saved.pg;
  });

  it("is ok against a migrated database", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("reports a missing DATABASE_URL without crashing", async () => {
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    const res = await GET();
    const body = await res.json();
    expect(res.status).toBe(503);
    expect(body).toMatchObject({ status: "error", reason: "missing_database_url" });
  });

  it("reports a malformed DATABASE_URL and never echoes it back", async () => {
    process.env.DATABASE_URL = "postgresql://user:p@ss word@@host";
    const res = await GET();
    const text = JSON.stringify(await res.json());
    expect(res.status).toBe(503);
    expect(text).toContain("invalid_database_url");
    expect(text).not.toContain("p@ss");
  });
});
