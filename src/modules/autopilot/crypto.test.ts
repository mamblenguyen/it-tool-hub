import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "./crypto";

const saved = { k: process.env.AUTOPILOT_SECRET_KEY, t: process.env.AUTOPILOT_WORKER_TOKEN };
beforeEach(() => {
  process.env.AUTOPILOT_SECRET_KEY = "a-secret-key-for-tests-0123456789";
});
afterEach(() => {
  if (saved.k === undefined) delete process.env.AUTOPILOT_SECRET_KEY;
  else process.env.AUTOPILOT_SECRET_KEY = saved.k;
  if (saved.t === undefined) delete process.env.AUTOPILOT_WORKER_TOKEN;
  else process.env.AUTOPILOT_WORKER_TOKEN = saved.t;
});

describe("account secret encryption", () => {
  it("round-trips and never stores the plain text", () => {
    const enc = encryptSecret("sk-ant-oat01-super-secret-token");
    expect(enc.startsWith("v1:")).toBe(true);
    expect(enc).not.toContain("super-secret");
    expect(decryptSecret(enc)).toBe("sk-ant-oat01-super-secret-token");
  });

  it("uses a fresh IV each time", () => {
    expect(encryptSecret("same")).not.toBe(encryptSecret("same"));
  });

  it("returns null for a different key, tampered data or garbage", () => {
    const enc = encryptSecret("token-value-1234567890");
    process.env.AUTOPILOT_SECRET_KEY = "another-key-0123456789abcdef";
    expect(decryptSecret(enc)).toBeNull();
    process.env.AUTOPILOT_SECRET_KEY = "a-secret-key-for-tests-0123456789";
    const parts = enc.split(":");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(decryptSecret(parts.join(":"))).toBeNull();
    expect(decryptSecret("not-encrypted")).toBeNull();
  });

  it("falls back to the worker token as key material and refuses to run with none", () => {
    delete process.env.AUTOPILOT_SECRET_KEY;
    process.env.AUTOPILOT_WORKER_TOKEN = "worker-token-0123456789abcdef";
    expect(decryptSecret(encryptSecret("x-token-123456789012345"))).toBe("x-token-123456789012345");
    delete process.env.AUTOPILOT_WORKER_TOKEN;
    expect(() => encryptSecret("x")).toThrow(/AUTOPILOT_SECRET_KEY/);
  });
});
