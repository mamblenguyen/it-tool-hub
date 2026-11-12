import { describe, expect, it } from "vitest";
import { defaultDualFisheyeCalibration, dualFisheyeToEquirect, looksLikeDualFisheye, parseInsta360Offset } from "@/modules/image-studio/lib";

function makeDualFisheye(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  const r = height / 2;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const front = x < width / 2;
      const cx = front ? width / 4 : (width * 3) / 4;
      const inside = Math.hypot(x + 0.5 - cx, y + 0.5 - r) < r;
      data[i] = inside && front ? 255 : 0;
      data[i + 2] = inside && !front ? 255 : 0;
      data[i + 3] = 255;
    }
  }
  return { data, width, height };
}

describe("dual fisheye → equirectangular", () => {
  const source = makeDualFisheye(400, 200);

  it("detects a dual-fisheye frame by its dark corners", () => {
    expect(looksLikeDualFisheye(source)).toBe(true);
  });

  it("maps the front lens to the centre and the back lens to the edges", () => {
    const out = dualFisheyeToEquirect(source, defaultDualFisheyeCalibration(400, 200), 400);
    expect(out.width).toBe(400);
    expect(out.height).toBe(200);
    const px = (x: number, y: number) => Array.from(out.data.slice((y * out.width + x) * 4, (y * out.width + x) * 4 + 3));
    expect(px(200, 100)).toEqual([255, 0, 0]);
    expect(px(2, 100)).toEqual([0, 0, 255]);
    expect(px(397, 100)).toEqual([0, 0, 255]);
    // không còn vùng đen ở cực trên/dưới
    expect(px(200, 1).some((v) => v > 0)).toBe(true);
    expect(px(200, 198).some((v) => v > 0)).toBe(true);
  });

  it("parses Insta360 lens offset metadata", () => {
    const text = "xx2_1477.555_1513.795_1518.008_0.000_0.000_90.000_1474.520_4555.441_1520.145_-0.282_0.231_-89.749_6080_3040_2054yy";
    expect(parseInsta360Offset(text, 6080, 3040)).toEqual({
      front: { cx: 1513.795, cy: 1518.008, radius: 1477.555 },
      back: { cx: 4555.441, cy: 1520.145, radius: 1474.52 },
    });
    expect(parseInsta360Offset("nothing here", 6080, 3040)).toBeNull();
  });
});

describe("sharpenImageData", () => {
  it("increases local contrast across an edge and leaves flat areas untouched", async () => {
    const { sharpenImageData } = await import("@/modules/image-studio/lib");
    const width = 6;
    const data = new Uint8ClampedArray(width * 4);
    [100, 100, 100, 150, 150, 150].forEach((v, x) => data.set([v, v, v, 255], x * 4));
    const out = sharpenImageData({ data, width, height: 1 }, 50).data;
    expect(out[0]).toBe(100);
    expect(out[2 * 4]).toBeLessThan(100);
    expect(out[3 * 4]).toBeGreaterThan(150);
    expect(out[5 * 4]).toBe(150);
  });
});

describe("renderEquirectToPerspective", () => {
  // Ảnh 360° mẫu: 1/4 trên màu xanh lá (trời), nửa trái đỏ (hướng tây), nửa phải xanh dương (hướng đông).
  const width = 360;
  const height = 180;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const color = y < height / 4 ? [0, 255, 0] : x < width / 2 ? [255, 0, 0] : [0, 0, 255];
      data.set([...color, 255], i);
    }
  }
  const source = { data, width, height };
  const center = (out: { data: Uint8ClampedArray; width: number; height: number }) => {
    const i = (Math.floor(out.height / 2) * out.width + Math.floor(out.width / 2)) * 4;
    return Array.from(out.data.slice(i, i + 3));
  };

  it("turns right/left with yaw and looks up with pitch", async () => {
    const { renderEquirectToPerspective } = await import("@/modules/image-studio/fisheye");
    const view = { width: 64, height: 36, fovDeg: 60 };
    expect(center(renderEquirectToPerspective(source, { ...view, yawDeg: 90, pitchDeg: 0 }))).toEqual([0, 0, 255]);
    expect(center(renderEquirectToPerspective(source, { ...view, yawDeg: -90, pitchDeg: 0 }))).toEqual([255, 0, 0]);
    expect(center(renderEquirectToPerspective(source, { ...view, yawDeg: 90, pitchDeg: 70 }))).toEqual([0, 255, 0]);
  });

  it("outputs the requested size", async () => {
    const { renderEquirectToPerspective } = await import("@/modules/image-studio/fisheye");
    const out = renderEquirectToPerspective(source, { width: 120, height: 80, fovDeg: 90, yawDeg: 0, pitchDeg: 0 });
    expect([out.width, out.height, out.data.length]).toEqual([120, 80, 120 * 80 * 4]);
  });
});
