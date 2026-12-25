import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, currentStep, hashRecoveryCode, matchTotp, newRecoveryCodes, totpCode } from "./totp";

const secret = base32Encode(Buffer.from("12345678901234567890"));

describe("mã 6 số", () => {
  it("khớp vector chuẩn RFC 6238", () => {
    expect(base32Decode(secret).toString()).toBe("12345678901234567890");
    expect(totpCode(secret, currentStep(59_000))).toBe("287082");
    expect(totpCode(secret, currentStep(1_111_111_109_000))).toBe("081804");
    expect(totpCode(secret, currentStep(2_000_000_000_000))).toBe("279037");
  });

  it("cho lệch 30 giây, từ chối mã cũ hơn và mã sai dạng", () => {
    const now = 1_111_111_109_000;
    expect(matchTotp(secret, "081804", now + 30_000)).toBe(currentStep(now));
    expect(matchTotp(secret, "081804", now + 90_000)).toBeNull();
    expect(matchTotp(secret, "81804", now)).toBeNull();
    expect(matchTotp("", "081804", now)).toBeNull();
  });

  it("mã dự phòng không phân biệt hoa thường hay dấu gạch", () => {
    const [code] = newRecoveryCodes();
    expect(code).toMatch(/^[A-Z2-7]{5}-[A-Z2-7]{5}$/);
    expect(hashRecoveryCode(code.toLowerCase().replace("-", ""))).toBe(hashRecoveryCode(code));
  });
});
