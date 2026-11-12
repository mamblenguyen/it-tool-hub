import { beforeEach, describe, expect, it } from "vitest";
import { can } from "@/modules/docs/auth/permissions";
import bcrypt from "bcryptjs";
import { hashPassword, needsRehash, verifyPassword } from "@/core/auth/password";
import { rateLimit, resetRateLimits } from "@/core/rate-limit";
import { safeUrl } from "@/core/url";
import { slugify } from "@/core/slug";

describe("docs permissions", () => {
  it("reviewers are read-only, editors cannot manage spaces, admins can", () => {
    expect(can("REVIEWER", "content:read")).toBe(true);
    expect(can("REVIEWER", "content:write")).toBe(false);
    expect(can("EDITOR", "content:publish")).toBe(true);
    expect(can("EDITOR", "space:manage")).toBe(false);
    expect(can("ADMIN", "space:manage")).toBe(true);
  });
});

describe("password hashing", () => {
  it("verifies correct and rejects wrong passwords", async () => {
    const h = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
  it("accepts bcrypt hashes imported from OurTask and flags them for upgrade", async () => {
    const legacy = await bcrypt.hash("old secret", 4);
    expect(await verifyPassword("old secret", legacy)).toBe(true);
    expect(await verifyPassword("wrong", legacy)).toBe(false);
    expect(needsRehash(legacy)).toBe(true);
    expect(needsRehash(await hashPassword("x"))).toBe(false);
  });
});

describe("rateLimit (stored in PostgreSQL)", () => {
  beforeEach(async () => {
    await resetRateLimits();
  });
  it("blocks after the limit within the window and resets after it", async () => {
    for (let i = 0; i < 3; i++) await rateLimit("k", 3, 1000);
    await expect(rateLimit("k", 3, 1000)).rejects.toMatchObject({ code: "RATE_LIMITED" });
    await expect(rateLimit("other", 3, 1000)).resolves.toBeUndefined();
    await new Promise((r) => setTimeout(r, 1100));
    await expect(rateLimit("k", 3, 1000)).resolves.toBeUndefined();
  });
});

describe("url + slug helpers", () => {
  it("only allows safe URLs", () => {
    expect(safeUrl("/docs/a")).toBe("/docs/a");
    expect(safeUrl("//evil.com")).toBeNull();
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl("https://ok.test/x")).toBe("https://ok.test/x");
  });
  it("slugifies Vietnamese text", () => {
    expect(slugify("Xác thực người dùng Đầu tiên")).toBe("xac-thuc-nguoi-dung-dau-tien");
  });
});
