import { describe, expect, it } from "vitest";
import { PAPERS, PHOTO_SIZES, alphaBounds, mmToPx, portraitCrop, sheetLayout } from "./layout";

const size = (id: string) => PHOTO_SIZES.find((s) => s.id === id)!;
const paper = (id: string) => PAPERS.find((p) => p.id === id)!;

describe("ảnh thẻ", () => {
  it("đổi mm sang pixel ở 300 dpi", () => {
    expect(mmToPx(25.4)).toBe(300);
    expect(mmToPx(30)).toBe(354);
    expect(mmToPx(40)).toBe(472);
  });

  it("tờ 10×15 xếp được 8 ảnh 3×4", () => {
    const l = sheetLayout(size("3x4"), paper("10x15"));
    expect(l.count).toBe(8);
    expect(l.places).toHaveLength(8);
  });

  it("tờ 10×15 xếp được 4 ảnh 4×6 (xoay giấy nếu có lợi)", () => {
    const l = sheetLayout(size("4x6"), paper("10x15"));
    expect(l.count).toBe(4);
  });

  it("không ảnh nào vượt ra ngoài tờ giấy hay chồng lên nhau", () => {
    for (const s of PHOTO_SIZES) {
      for (const p of PAPERS) {
        const l = sheetLayout(s, p);
        for (const a of l.places) {
          expect(a.x).toBeGreaterThanOrEqual(0);
          expect(a.y).toBeGreaterThanOrEqual(0);
          expect(a.x + a.w).toBeLessThanOrEqual(l.sheet.wMm + 1e-9);
          expect(a.y + a.h).toBeLessThanOrEqual(l.sheet.hMm + 1e-9);
        }
        for (let i = 0; i < l.places.length; i++) {
          for (let j = i + 1; j < l.places.length; j++) {
            const a = l.places[i];
            const b = l.places[j];
            const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
            expect(overlap, `${s.id} trên ${p.id}`).toBe(false);
          }
        }
      }
    }
  });

  it("ảnh lớn hơn giấy thì không xếp được ảnh nào", () => {
    expect(sheetLayout({ wMm: 300, hMm: 400 }, paper("10x15")).count).toBe(0);
  });

  it("tìm hộp bao của chủ thể trong mặt nạ", () => {
    const w = 6;
    const h = 5;
    const alpha = new Uint8ClampedArray(w * h);
    alpha[1 * w + 2] = 255;
    alpha[3 * w + 4] = 255;
    alpha[0] = 40; // dưới ngưỡng, bị bỏ qua
    expect(alphaBounds(alpha, w, h)).toEqual({ x: 2, y: 1, w: 3, h: 3 });
    expect(alphaBounds(new Uint8ClampedArray(w * h), w, h)).toBeNull();
  });

  it("khung cắt đúng tỉ lệ và đặt quanh chủ thể", () => {
    const c = portraitCrop({ x: 100, y: 50, w: 200, h: 400 }, 3 / 4);
    expect(c.w / c.h).toBeCloseTo(0.75, 5);
    expect(c.x + c.w / 2).toBeCloseTo(200, 5);
    expect(c.y).toBeLessThan(50);
    expect(c.h).toBeGreaterThan(400);
  });
});
