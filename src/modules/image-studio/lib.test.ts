import { describe, expect, it } from "vitest";
import { isInspFile, normalizeCropRect, projectEquirectangularToPerspective, resolveAspectPreset, resolvePresetSize, resolvePanoramaCrop, resolveReferenceStylePreset } from "@/modules/image-studio/lib";

describe("image studio helpers", () => {
  it("resolves known presets to their size", () => {
    expect(resolvePresetSize("1920x1080")).toEqual({ width: 1920, height: 1080 });
    expect(resolvePresetSize("1080x1350")).toEqual({ width: 1080, height: 1350 });
    expect(resolvePresetSize("unknown")).toBeNull();
  });

  it("resolves social media aspect presets", () => {
    expect(resolveAspectPreset("1:1")).toEqual({ width: 1080, height: 1080 });
    expect(resolveAspectPreset("9:16")).toEqual({ width: 1080, height: 1920 });
    expect(resolveAspectPreset("unknown")).toBeNull();
  });

  it("detects INSP filenames", () => {
    expect(isInspFile("sample.insp")).toBe(true);
    expect(isInspFile("photo.jpg")).toBe(false);
  });

  it("resolves reference style presets for panorama and room layouts", () => {
    expect(resolveReferenceStylePreset("panorama-360")).toEqual({ width: 2048, height: 1024, label: "Panorama 360°" });
    expect(resolveReferenceStylePreset("room-wide")).toEqual({ width: 1800, height: 980, label: "Không gian rộng" });
    expect(resolveReferenceStylePreset("unknown")).toBeNull();
  });

  it("creates a wide crop for a room-style reference from a panorama input", () => {
    expect(resolvePanoramaCrop(5000, 2500, "room-wide")).toMatchObject({
      width: 3600,
      height: 2000,
      x: 700,
      y: 250,
    });
  });

  it("projects an equirectangular panorama into a perspective view", () => {
    const output = projectEquirectangularToPerspective({ width: 2000, height: 1000 }, 120, 0, 0);
    expect(output.width).toBe(2000);
    expect(output.height).toBe(1000);
    expect(output.fov).toBe(120);
  });

  it("clamps crop rectangle to valid image bounds", () => {
    expect(normalizeCropRect({ x: 1000, y: 400, width: 5000, height: 3000 }, 1600, 900)).toEqual({
      x: 1000,
      y: 400,
      width: 600,
      height: 500,
    });
  });
});

describe("batch file names", () => {
  it("numbers files with the room code and sanitises the prefix", async () => {
    const { buildBatchFileName, isInspFile } = await import("@/modules/image-studio/lib");
    expect(buildBatchFileName("P302", 0, 12, "image/jpeg")).toBe("P302-01.jpg");
    expect(buildBatchFileName("Phòng 3/02", 9, 120, "image/png")).toBe("Phòng-3-02-010.png");
    expect(isInspFile("inspiration.jpg")).toBe(false);
  });
});
