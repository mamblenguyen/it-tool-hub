/// <reference lib="webworker" />
// Ghép ảnh INSP dual-fisheye → equirectangular chạy ở đây để trang không bị đứng trong ~2 giây xử lý.
import { dualFisheyeToEquirect, sharpenImageData, type DualFisheyeCalibration } from "./fisheye";

export type StitchRequest = {
  id: number;
  pixels: ArrayBuffer;
  width: number;
  height: number;
  calibration: DualFisheyeCalibration;
  outputWidth: number;
  sharpen: number;
};

export type StitchResponse =
  | { id: number; ok: true; pixels: ArrayBuffer; width: number; height: number }
  | { id: number; ok: false; message: string };

self.onmessage = (event: MessageEvent<StitchRequest>) => {
  const { id, pixels, width, height, calibration, outputWidth, sharpen } = event.data;
  try {
    const stitched = dualFisheyeToEquirect({ data: new Uint8ClampedArray(pixels), width, height }, calibration, outputWidth);
    const result = sharpenImageData(stitched, sharpen);
    const buffer = result.data.buffer as ArrayBuffer;
    (self as unknown as DedicatedWorkerGlobalScope).postMessage(
      { id, ok: true, pixels: buffer, width: result.width, height: result.height } satisfies StitchResponse,
      [buffer],
    );
  } catch (error) {
    self.postMessage({ id, ok: false, message: error instanceof Error ? error.message : "Ghép ảnh thất bại" } satisfies StitchResponse);
  }
};
