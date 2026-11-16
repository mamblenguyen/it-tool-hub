import { describe, expect, it } from "vitest";
import { pickSampleTiles, readExifOrientation, ssimLuma, stripJpegMetadata } from "@/modules/image-studio/compress";

function segment(marker: number, payload: number[]) {
  const length = payload.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...payload];
}

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

function exifWithOrientation(orientation: number) {
  return [
    ...ascii("Exif"), 0, 0,
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, // TIFF little-endian
    0x01, 0x00,
    0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, orientation, 0x00, 0x00, 0x00,
    0, 0, 0, 0,
  ];
}

describe("ssimLuma", () => {
  it("returns 1 for identical images and less for noisy ones", () => {
    const w = 32, h = 32;
    const a = new Float32Array(w * h).map((_, i) => (i * 7) % 255);
    const b = a.map((v, i) => v + ((i % 3) - 1) * 40);
    expect(ssimLuma(a, a, w, h)).toBeCloseTo(1, 6);
    expect(ssimLuma(a, b, w, h)).toBeLessThan(0.95);
  });
});

describe("pickSampleTiles", () => {
  it("uses the whole image when small and 5 tiles inside bounds when large", () => {
    expect(pickSampleTiles(400, 300)).toEqual([{ x: 0, y: 0, width: 400, height: 300 }]);
    const tiles = pickSampleTiles(6000, 4000);
    expect(tiles).toHaveLength(5);
    for (const t of tiles) {
      expect(t.x + t.width).toBeLessThanOrEqual(6000);
      expect(t.y + t.height).toBeLessThanOrEqual(4000);
    }
  });
});

describe("stripJpegMetadata", () => {
  const scan = [...segment(0xda, [1, 2, 3]), 0x11, 0xff, 0x00, 0x22, 0xff, 0xd9];

  it("drops EXIF/XMP/comments and trailing embedded images but keeps ICC and image data", () => {
    const icc = segment(0xe2, [...ascii("ICC_PROFILE"), 0, 9, 9]);
    const jpeg = Uint8Array.from([
      0xff, 0xd8,
      ...segment(0xe0, [...ascii("JFIF"), 0]),
      ...segment(0xe1, exifWithOrientation(1)),
      ...segment(0xe1, ascii("http://ns.adobe.com/xap/1.0/ big xmp")),
      ...icc,
      ...segment(0xe2, [...ascii("MPF"), 0, 1, 2]),
      ...segment(0xfe, ascii("comment")),
      ...segment(0xdb, [0, 1, 2, 3]),
      ...scan,
      0xff, 0xd8, 0xff, 0xd9, // ảnh phụ nhúng sau EOI
    ]);
    const out = stripJpegMetadata(jpeg)!;
    expect(out.length).toBeLessThan(jpeg.length);
    expect(Array.from(out)).toEqual([0xff, 0xd8, ...segment(0xe0, [...ascii("JFIF"), 0]), ...icc, ...segment(0xdb, [0, 1, 2, 3]), ...scan]);
  });

  it("keeps a minimal orientation tag so the photo is not rotated", () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, ...segment(0xe1, exifWithOrientation(6)), ...scan]);
    const out = stripJpegMetadata(jpeg)!;
    expect(out[2]).toBe(0xff);
    expect(out[3]).toBe(0xe1);
    const len = (out[4] << 8) | out[5];
    expect(readExifOrientation(out.subarray(6, 4 + len))).toBe(6);
  });

  it("rejects non-JPEG input", () => {
    expect(stripJpegMetadata(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
  });
});
