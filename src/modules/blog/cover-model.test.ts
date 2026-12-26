import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { DEFAULT_SHOT, PALETTES, SHOTS, blobs, apiError, extractImage, imagePrompt, pickShot } from "./cover-model";

describe("ảnh bìa bài viết", () => {
  it("chọn ảnh chụp màn hình theo chủ đề, có dấu hay không đều được", () => {
    expect(pickShot("Tạo mã QR nhận tiền chuyển khoản nhanh", "QR nhận tiền")).toBe("qr-pay");
    expect(pickShot("Cách cài nhắc ngày giỗ âm lịch trên điện thoại", "nhắc ngày giỗ")).toBe("reminders");
    expect(pickShot("Chia tiền đi chơi nhóm không cãi nhau", "chia tiền")).toBe("split-bill");
    expect(pickShot("Ghi sổ thu chi hằng tháng", "")).toBe("expense");
    expect(pickShot("Đọc số thành chữ: ghi số tiền trên hóa đơn", "số tiền bằng chữ")).toBe("doc-so");
    expect(pickShot("Chủ đề không liên quan", "abc")).toBe(DEFAULT_SHOT);
  });

  it("mọi ảnh chụp được dùng đều có file trong public/blog-shots", () => {
    for (const name of [...SHOTS.map((s) => s.name), DEFAULT_SHOT]) {
      expect(existsSync(path.join(process.cwd(), "public", "blog-shots", `${name}.jpg`)), name).toBe(true);
    }
  });

  it("đọc ảnh từ cả hai kiểu trả lời của Gemini", () => {
    expect(extractImage({ steps: [{ type: "model_output", content: [{ type: "text", text: "x" }, { type: "image", data: "QUJD", mime_type: "image/png" }] }] })).toEqual({ data: "QUJD", mime: "image/png" });
    expect(extractImage({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/jpeg", data: "QUJD" } }] } }] })).toEqual({ data: "QUJD", mime: "image/jpeg" });
    expect(extractImage({ steps: [] })).toBeNull();
    expect(extractImage(null)).toBeNull();
  });

  it("đọc được lời báo lỗi và lời nhắc cấm chữ trong ảnh", () => {
    expect(apiError({ error: { message: "API key not valid" } })).toBe("API key not valid");
    expect(apiError(null)).toBe("");
    expect(imagePrompt("Nhắc giỗ", "giỗ")).toMatch(/no text/i);
  });

  it("nền vẽ bằng code: mỗi chủ đề có bảng màu, cùng bài ra cùng nền, bài khác ra nền khác", () => {
    for (const name of [...SHOTS.map((s) => s.name), DEFAULT_SHOT]) expect(PALETTES[name], name).toBeTruthy();
    expect(blobs("Bài A")).toEqual(blobs("Bài A"));
    expect(blobs("Bài A")).not.toEqual(blobs("Bài B"));
    expect(blobs("x", 5)).toHaveLength(5);
  });
});
