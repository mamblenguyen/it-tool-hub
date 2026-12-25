import { describe, expect, it } from "vitest";
import { openBackup, openSecret, sealBackup, sealSecret, type Backup } from "./format";
import { requestOrigin } from "./origin";

const sample: Backup = { format: 1, createdAt: "2026-01-01T00:00:00.000Z", migrations: ["a"], tables: { T: '[{"n":12345678901234567890}]' } };

describe("sao lưu", () => {
  it("mở lại đúng nội dung và không lộ dữ liệu trong file", () => {
    const file = sealBackup(sample, "mat-khau-rat-dai");
    expect(file.includes("12345678901234567890")).toBe(false);
    expect(openBackup(file, "mat-khau-rat-dai")).toEqual(sample);
  });

  it("từ chối sai mật khẩu, file bị sửa và file lạ", () => {
    const file = sealBackup(sample, "mat-khau-rat-dai");
    expect(() => openBackup(file, "mat-khau-khac-han")).toThrow("Sai mật khẩu");
    const broken = Buffer.from(file);
    broken[broken.length - 1] ^= 1;
    expect(() => openBackup(broken, "mat-khau-rat-dai")).toThrow("Sai mật khẩu");
    expect(() => openBackup(Buffer.from("PGDMPxxxxxxxxxxxx"), "x")).toThrow("Không phải file");
  });

  it("bí mật chỉ mở được bằng đúng khóa máy chủ", () => {
    const sealed = sealSecret("token-123", "khoa-a");
    expect(sealed).not.toContain("token-123");
    expect(openSecret(sealed, "khoa-a")).toBe("token-123");
    expect(openSecret(sealed, "khoa-b")).toBe("");
  });

  it("lấy địa chỉ công khai từ header của proxy", () => {
    expect(requestOrigin(new Headers({ "x-forwarded-host": "hub.example", "x-forwarded-proto": "https" }))).toBe("https://hub.example");
    expect(requestOrigin(new Headers({ host: "localhost:3217" }))).toBe("http://localhost:3217");
  });
});
