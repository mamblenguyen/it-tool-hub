/**
 * Xử lý ảnh 360° thuần (không dùng DOM) để chạy được cả trên main thread lẫn trong Web Worker:
 * ghép dual-fisheye (INSP) → equirectangular, làm nét, chiếu equirectangular → ảnh phẳng (perspective).
 */

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
/* ------------------------------------------------------------------ */
/* Dual-fisheye (INSP) → equirectangular 360°                          */
/* ------------------------------------------------------------------ */

export const DEFAULT_FISHEYE_FOV = 200;

export type FisheyeLens = { cx: number; cy: number; radius: number };
export type DualFisheyeCalibration = { front: FisheyeLens; back: FisheyeLens; fovDeg: number };
export type RawImageData = { data: Uint8ClampedArray; width: number; height: number };

export function defaultDualFisheyeCalibration(width: number, height: number, fovDeg: number = DEFAULT_FISHEYE_FOV): DualFisheyeCalibration {
  const half = width / 2;
  const radius = Math.min(half, height) / 2;
  return {
    front: { cx: half / 2, cy: height / 2, radius },
    back: { cx: half + half / 2, cy: height / 2, radius },
    fovDeg,
  };
}

/**
 * Đọc chuỗi "offset" hiệu chỉnh ống kính mà Insta360 nhúng trong file INSP
 * (dạng `2_r_cx_cy_yaw_pitch_roll_r_cx_cy_yaw_pitch_roll_...`). Trả về null nếu không hợp lệ.
 */
export function parseInsta360Offset(text: string, width: number, height: number): Pick<DualFisheyeCalibration, "front" | "back"> | null {
  const pattern = /(?:^|[^\d.\-])2_((?:-?\d+(?:\.\d+)?_){11,}-?\d+(?:\.\d+)?)/g;
  const half = width / 2;
  const validLens = (lens: FisheyeLens, minX: number, maxX: number) =>
    lens.cx > minX && lens.cx < maxX && lens.cy > height * 0.3 && lens.cy < height * 0.7 && lens.radius > height * 0.3 && lens.radius < height * 0.7;

  for (const match of text.matchAll(pattern)) {
    const nums = match[1].split("_").map(Number);
    if (nums.length < 12 || nums.some((value) => !Number.isFinite(value))) continue;
    const a = nums.slice(0, 3);
    const b = nums.slice(6, 9);
    const orders: Array<[number, number, number]> = [
      [1, 2, 0], // r, cx, cy
      [0, 1, 2], // cx, cy, r
    ];
    for (const [ix, iy, ir] of orders) {
      const front = { cx: a[ix], cy: a[iy], radius: a[ir] };
      const back = { cx: b[ix], cy: b[iy], radius: b[ir] };
      if (validLens(front, 0, half) && validLens(back, half, width)) {
        return { front, back };
      }
    }
  }
  return null;
}

export async function readInspCalibration(file: Blob, width: number, height: number, fovDeg: number): Promise<DualFisheyeCalibration> {
  const fallback = defaultDualFisheyeCalibration(width, height, fovDeg);
  try {
    const maxBytes = 64 * 1024 * 1024;
    const blob = file.size > maxBytes ? file.slice(file.size - maxBytes) : file;
    const text = new TextDecoder("latin1").decode(await blob.arrayBuffer());
    const parsed = parseInsta360Offset(text, width, height);
    return parsed ? { ...parsed, fovDeg } : fallback;
  } catch {
    return fallback;
  }
}

/** Ảnh dual-fisheye có tỷ lệ ~2:1 và 4 góc của mỗi nửa gần như đen. */
export function looksLikeDualFisheye(image: RawImageData): boolean {
  const { data, width, height } = image;
  if (Math.abs(width / height - 2) > 0.1) return false;
  const patch = Math.max(2, Math.round(height * 0.03));
  const half = Math.floor(width / 2);
  const corners: Array<[number, number]> = [
    [0, 0], [half - patch, 0], [0, height - patch], [half - patch, height - patch],
    [half, 0], [width - patch, 0], [half, height - patch], [width - patch, height - patch],
  ];
  let dark = 0;
  for (const [sx, sy] of corners) {
    let sum = 0;
    for (let y = sy; y < sy + patch; y += 1) {
      for (let x = sx; x < sx + patch; x += 1) {
        const i = (y * width + x) * 4;
        sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
      }
    }
    if (sum / (patch * patch) < 48) dark += 1;
  }
  return dark >= 6;
}

/**
 * Chiếu ảnh dual-fisheye (2 vòng tròn cạnh nhau, ống trước bên trái, ống sau bên phải)
 * thành ảnh equirectangular 360° (tỷ lệ 2:1), có hòa trộn vùng chồng lấn giữa 2 ống kính.
 * Mô hình fisheye equidistant: r = R * θ / (FOV / 2).
 */
export function dualFisheyeToEquirect(source: RawImageData, calibration: DualFisheyeCalibration, outputWidth: number): RawImageData {
  const outW = Math.max(2, Math.round(outputWidth / 2) * 2);
  const outH = outW / 2;
  const out = new Uint8ClampedArray(outW * outH * 4);
  const { data: src, width: sw, height: sh } = source;

  const halfFov = (clamp(calibration.fovDeg, 180, 240) * Math.PI) / 360;
  const overlap = halfFov - Math.PI / 2; // phần vượt quá 90° của mỗi ống
  const blend = Math.max(overlap * 0.6, 0.0001);
  const maxTheta = Math.PI / 2 + Math.max(overlap * 0.95, 0.0001);

  // Nội suy bicubic (Catmull-Rom): giữ chi tiết/cạnh sắc hơn bilinear.
  const wx = new Float64Array(4);
  const wy = new Float64Array(4);
  const xs = new Int32Array(4);
  const ys = new Int32Array(4);
  const cubicWeights = (t: number, w: Float64Array) => {
    const t2 = t * t;
    const t3 = t2 * t;
    w[0] = -0.5 * t3 + t2 - 0.5 * t;
    w[1] = 1.5 * t3 - 2.5 * t2 + 1;
    w[2] = -1.5 * t3 + 2 * t2 + 0.5 * t;
    w[3] = 0.5 * t3 - 0.5 * t2;
  };

  const sample = (lens: FisheyeLens, theta: number, phi: number, rgba: number[]) => {
    const r = (theta / halfFov) * lens.radius;
    const fx = lens.cx + r * Math.cos(phi) - 0.5;
    const fy = lens.cy - r * Math.sin(phi) - 0.5;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    cubicWeights(fx - ix, wx);
    cubicWeights(fy - iy, wy);
    for (let k = 0; k < 4; k += 1) {
      xs[k] = clamp(ix - 1 + k, 0, sw - 1);
      ys[k] = clamp(iy - 1 + k, 0, sh - 1) * sw;
    }
    let r0 = 0;
    let g0 = 0;
    let b0 = 0;
    for (let j = 0; j < 4; j += 1) {
      const row = ys[j];
      const wyj = wy[j];
      for (let i = 0; i < 4; i += 1) {
        const w = wx[i] * wyj;
        const p = (row + xs[i]) * 4;
        r0 += src[p] * w;
        g0 += src[p + 1] * w;
        b0 += src[p + 2] * w;
      }
    }
    rgba[0] = r0;
    rgba[1] = g0;
    rgba[2] = b0;
  };

  const sinLon = new Float64Array(outW);
  const cosLon = new Float64Array(outW);
  for (let u = 0; u < outW; u += 1) {
    const lon = ((u + 0.5) / outW - 0.5) * Math.PI * 2;
    sinLon[u] = Math.sin(lon);
    cosLon[u] = Math.cos(lon);
  }

  const a: number[] = [0, 0, 0, 0];
  const b: number[] = [0, 0, 0, 0];

  for (let v = 0; v < outH; v += 1) {
    const lat = (0.5 - (v + 0.5) / outH) * Math.PI;
    const cosLat = Math.cos(lat);
    const y = Math.sin(lat);
    for (let u = 0; u < outW; u += 1) {
      const x = cosLat * sinLon[u];
      const z = cosLat * cosLon[u];

      // Góc so với trục ống trước (+z) và ống sau (-z)
      const thetaFront = Math.acos(clamp(z, -1, 1));
      const thetaBack = Math.PI - thetaFront;

      // Trọng số hòa trộn quanh đường biên 90°
      const t = clamp((thetaFront - (Math.PI / 2 - blend)) / (2 * blend), 0, 1);
      let wBack = t * t * (3 - 2 * t);
      if (thetaFront > maxTheta) wBack = 1;
      if (thetaBack > maxTheta) wBack = 0;

      const o = (v * outW + u) * 4;
      if (wBack < 1) sample(calibration.front, thetaFront, Math.atan2(y, x), a);
      if (wBack > 0) sample(calibration.back, thetaBack, Math.atan2(y, -x), b);

      for (let c = 0; c < 3; c += 1) {
        out[o + c] = wBack <= 0 ? a[c] : wBack >= 1 ? b[c] : a[c] * (1 - wBack) + b[c] * wBack;
      }
      out[o + 3] = 255;
    }
  }

  return { data: out, width: outW, height: outH };
}

/**
 * Làm nét kiểu unsharp mask: out = src + amount * (src - blur(src)).
 * `strength` 0–100 (0 = tắt). Blur dùng kernel 3x3 [1 2 1] tách hai chiều.
 */
export function sharpenImageData(image: RawImageData, strength: number): RawImageData {
  const amount = clamp(strength, 0, 100) / 100 * 1.5;
  if (amount <= 0) return image;
  const { data, width, height } = image;
  const tmp = new Float32Array(width * height * 3);
  // blur ngang
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const l = (y * width + Math.max(0, x - 1)) * 4;
      const m = (y * width + x) * 4;
      const r = (y * width + Math.min(width - 1, x + 1)) * 4;
      const t = (y * width + x) * 3;
      tmp[t] = (data[l] + 2 * data[m] + data[r]) / 4;
      tmp[t + 1] = (data[l + 1] + 2 * data[m + 1] + data[r + 1]) / 4;
      tmp[t + 2] = (data[l + 2] + 2 * data[m + 2] + data[r + 2]) / 4;
    }
  }
  const out = new Uint8ClampedArray(data.length);
  // blur dọc + unsharp
  for (let y = 0; y < height; y += 1) {
    const up = Math.max(0, y - 1) * width;
    const mid = y * width;
    const down = Math.min(height - 1, y + 1) * width;
    for (let x = 0; x < width; x += 1) {
      const o = (mid + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        const blurred = (tmp[(up + x) * 3 + c] + 2 * tmp[(mid + x) * 3 + c] + tmp[(down + x) * 3 + c]) / 4;
        out[o + c] = data[o + c] + amount * (data[o + c] - blurred);
      }
      out[o + 3] = data[o + 3];
    }
  }
  return { data: out, width, height };
}

export const DEFAULT_FISHEYE_SHARPEN = 35;

export type PerspectiveView = {
  width: number;
  height: number;
  /** Góc nhìn ngang (độ) */
  fovDeg: number;
  /** Xoay ngang (độ), dương = quay sang phải */
  yawDeg: number;
  /** Ngẩng/cúi (độ), dương = nhìn lên */
  pitchDeg: number;
};

/**
 * Chiếu ảnh equirectangular 360° thành ảnh phẳng như chụp bằng máy ảnh thường (rectilinear),
 * nội suy bilinear và nối vòng theo chiều ngang.
 */
export function renderEquirectToPerspective(source: RawImageData, view: PerspectiveView): RawImageData {
  const width = Math.max(1, Math.round(view.width));
  const height = Math.max(1, Math.round(view.height));
  const out = new Uint8ClampedArray(width * height * 4);
  const { data: src, width: sw, height: sh } = source;

  const tanX = Math.tan((clamp(view.fovDeg, 10, 150) * Math.PI) / 360);
  const tanY = tanX * (height / width);
  const yaw = (view.yawDeg * Math.PI) / 180;
  const pitch = (clamp(view.pitchDeg, -90, 90) * Math.PI) / 180;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  for (let j = 0; j < height; j += 1) {
    const py = (1 - ((j + 0.5) / height) * 2) * tanY;
    for (let i = 0; i < width; i += 1) {
      const px = (((i + 0.5) / width) * 2 - 1) * tanX;
      // ngẩng/cúi quanh trục x, rồi xoay ngang quanh trục y
      const y1 = py * cp + sp;
      const z1 = -py * sp + cp;
      const x2 = px * cy + z1 * sy;
      const z2 = -px * sy + z1 * cy;
      const lon = Math.atan2(x2, z2);
      const lat = Math.atan2(y1, Math.hypot(x2, z2));

      const fx = (lon / (2 * Math.PI) + 0.5) * sw - 0.5;
      const fy = clamp((0.5 - lat / Math.PI) * sh - 0.5, 0, sh - 1);
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = fx - x0;
      const ty = fy - y0;
      const xa = ((x0 % sw) + sw) % sw;
      const xb = (xa + 1) % sw;
      const ya = y0 * sw;
      const yb = Math.min(y0 + 1, sh - 1) * sw;
      const o = (j * width + i) * 4;
      for (let c = 0; c < 3; c += 1) {
        const top = src[(ya + xa) * 4 + c] * (1 - tx) + src[(ya + xb) * 4 + c] * tx;
        const bottom = src[(yb + xa) * 4 + c] * (1 - tx) + src[(yb + xb) * 4 + c] * tx;
        out[o + c] = top * (1 - ty) + bottom * ty;
      }
      out[o + 3] = 255;
    }
  }

  return { data: out, width, height };
}
