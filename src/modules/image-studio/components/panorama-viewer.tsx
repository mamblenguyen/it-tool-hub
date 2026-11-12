"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Compass, RotateCcw } from "lucide-react";
import {
  buildOutputFileName,
  canvasSourceToRaw,
  loadProcessingSource,
  renderEquirectToPerspective,
  type OutputFormat,
  type ProcessedImage,
  type RawImageData,
} from "@/modules/image-studio/lib";

const EXPORT_SIZES = {
  "16:9": { width: 1920, height: 1080 },
  "4:3": { width: 1600, height: 1200 },
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
  "9:16": { width: 1080, height: 1920 },
} as const;
type ExportRatio = keyof typeof EXPORT_SIZES;

const QUICK_VIEWS = [
  { label: "Trước", yaw: 0 },
  { label: "Phải", yaw: 90 },
  { label: "Sau", yaw: 180 },
  { label: "Trái", yaw: -90 },
] as const;

type View = { yaw: number; pitch: number; fov: number };
const DEFAULT_VIEW: View = { yaw: 0, pitch: 0, fov: 90 };
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/* ---------------------------- WebGL renderer ---------------------------- */
// Cùng công thức với renderEquirectToPerspective (fisheye.ts) để ảnh xuất khớp với ảnh đang xem.
const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAGMENT_SHADER = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uTanX, uTanY, uYaw, uPitch;
const float PI = 3.14159265358979;
void main() {
  float px = vUv.x * uTanX;
  float py = vUv.y * uTanY;
  float cp = cos(uPitch), sp = sin(uPitch), cy = cos(uYaw), sy = sin(uYaw);
  float y1 = py * cp + sp;
  float z1 = -py * sp + cp;
  float x2 = px * cy + z1 * sy;
  float z2 = -px * sy + z1 * cy;
  float lon = atan(x2, z2);
  float lat = atan(y1, length(vec2(x2, z2)));
  vec2 uv = vec2(fract(lon / (2.0 * PI) + 0.5), clamp(0.5 - lat / PI, 0.0, 1.0));
  gl_FragColor = texture2D(uTex, uv);
}`;

type GlRenderer = {
  draw: (view: View, width: number, height: number) => void;
  /** Giải phóng tài nguyên; `loseContext` chỉ dùng khi canvas bị gỡ khỏi trang. */
  dispose: (loseContext?: boolean) => void;
};

function createGlRenderer(canvas: HTMLCanvasElement, source: CanvasImageSource, width: number, height: number): GlRenderer | null {
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: false, antialias: false });
  if (!gl || gl.isContextLost()) return null;
  const maxTexture = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, 8192);
  const texture = fitTexture(source, width, height, maxTexture);

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vs || !fs) return null;
  const program = gl.createProgram()!;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texture);
  if (gl.getError() !== gl.NO_ERROR) return null;

  const loc = (name: string) => gl.getUniformLocation(program, name);
  const uTanX = loc("uTanX");
  const uTanY = loc("uTanY");
  const uYaw = loc("uYaw");
  const uPitch = loc("uPitch");

  return {
    draw(view, width, height) {
      gl.viewport(0, 0, width, height);
      const tanX = Math.tan((view.fov * Math.PI) / 360);
      gl.uniform1f(uTanX, tanX);
      gl.uniform1f(uTanY, tanX * (height / width));
      gl.uniform1f(uYaw, (view.yaw * Math.PI) / 180);
      gl.uniform1f(uPitch, (view.pitch * Math.PI) / 180);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose(loseContext = false) {
      gl.deleteTexture(tex);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (loseContext) gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

/** Thu nhỏ ảnh nguồn nếu vượt giới hạn texture của GPU. */
function fitTexture(source: CanvasImageSource, width: number, height: number, maxSize: number): TexImageSource {
  if (width <= maxSize && height <= maxSize && (source instanceof HTMLCanvasElement || source instanceof HTMLImageElement)) return source;
  const scale = Math.min(1, maxSize / width, maxSize / height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(width * scale));
  canvas.height = Math.max(1, Math.floor(height * scale));
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/* ------------------------------- Component ------------------------------ */

type Props = {
  file: File;
  fisheyeFov?: number;
  fisheyeSharpen?: number;
  outputFormat: OutputFormat;
  quality: number;
  /** Ảnh vừa xuất được thêm vào danh sách kết quả (để tải riêng hoặc gom ZIP). */
  onExport: (image: ProcessedImage) => void;
};

export function PanoramaViewer({ file, fisheyeFov, fisheyeSharpen, outputFormat, quality, onExport }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<GlRenderer | null>(null);
  const cpuSourceRef = useRef<RawImageData | null>(null);
  const fullSourceRef = useRef<{ source: CanvasImageSource; width: number; height: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number; view: View } | null>(null);
  const frameRef = useRef(0);

  const [view, setView] = useState<View>(DEFAULT_VIEW);
  const [ratio, setRatio] = useState<ExportRatio>("16:9");
  const [status, setStatus] = useState<{ file: File | null; state: "loading" | "ready" | "error"; message?: string }>({ file: null, state: "loading" });
  const [exporting, setExporting] = useState(false);
  const loaded = status.file === file ? status : { state: "loading" as const };

  // Nạp ảnh 360° (INSP sẽ được ghép trước) và dựng bộ render.
  useEffect(() => {
    let cancelled = false;
    loadProcessingSource(file, { fisheyeFov, fisheyeSharpen })
      .then(({ source, width, height }) => {
        if (cancelled || !canvasRef.current) return;
        fullSourceRef.current = { source, width, height };
        rendererRef.current?.dispose();
        rendererRef.current = createGlRenderer(canvasRef.current, source, width, height);
        // Không có WebGL: render bằng CPU từ bản thu nhỏ của ảnh.
        cpuSourceRef.current = rendererRef.current ? null : canvasSourceToRaw(source, Math.min(width, 2048), Math.round(Math.min(width, 2048) / 2));
        setStatus({ file, state: "ready" });
      })
      .catch((error: unknown) => {
        if (!cancelled) setStatus({ file, state: "error", message: error instanceof Error ? error.message : "Không thể mở ảnh 360°" });
      });
    return () => {
      cancelled = true;
    };
  }, [file, fisheyeFov, fisheyeSharpen]);

  useEffect(() => () => rendererRef.current?.dispose(true), []);

  // Vẽ lại khi đổi góc nhìn / tỷ lệ khung.
  useEffect(() => {
    if (loaded.state !== "ready") return;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const cssWidth = canvas.clientWidth || 640;
      const cssHeight = canvas.clientHeight || 360;
      const renderer = rendererRef.current;
      const cpu = cpuSourceRef.current;
      if (renderer) {
        canvas.width = Math.round(cssWidth * scale);
        canvas.height = Math.round(cssHeight * scale);
        renderer.draw(view, canvas.width, canvas.height);
      } else if (cpu) {
        canvas.width = Math.min(800, Math.round(cssWidth));
        canvas.height = Math.round(canvas.width * (cssHeight / cssWidth));
        const flat = renderEquirectToPerspective(cpu, { width: canvas.width, height: canvas.height, fovDeg: view.fov, yawDeg: view.yaw, pitchDeg: view.pitch });
        canvas.getContext("2d")?.putImageData(new ImageData(flat.data as Uint8ClampedArray<ArrayBuffer>, flat.width, flat.height), 0, 0);
      }
    });
  }, [view, ratio, loaded.state]);

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { x: event.clientX, y: event.clientY, view };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const degPerPx = drag.view.fov / (event.currentTarget.clientWidth || 640);
    const yaw = drag.view.yaw - (event.clientX - drag.x) * degPerPx;
    setView({
      ...drag.view,
      yaw: ((((yaw + 180) % 360) + 360) % 360) - 180,
      pitch: clamp(drag.view.pitch + (event.clientY - drag.y) * degPerPx, -89, 89),
    });
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  // Wheel cần passive: false để chặn trang cuộn khi zoom.
  const wheelRef = useCallback((canvas: HTMLCanvasElement | null) => {
    canvasRef.current = canvas;
    if (!canvas) return;
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        setView((current) => ({ ...current, fov: clamp(current.fov * (1 + event.deltaY * 0.001), 30, 120) }));
      },
      { passive: false },
    );
  }, []);

  const exportView = async () => {
    const full = fullSourceRef.current;
    if (!full) return;
    setExporting(true);
    try {
      // Nhường một frame để nút kịp hiện trạng thái "Đang xuất…".
      await new Promise((resolve) => setTimeout(resolve, 30));
      const size = EXPORT_SIZES[ratio];
      const flat = renderEquirectToPerspective(canvasSourceToRaw(full.source, full.width, full.height), {
        width: size.width,
        height: size.height,
        fovDeg: view.fov,
        yawDeg: view.yaw,
        pitchDeg: view.pitch,
      });
      const canvas = document.createElement("canvas");
      canvas.width = flat.width;
      canvas.height = flat.height;
      canvas.getContext("2d")?.putImageData(new ImageData(flat.data as Uint8ClampedArray<ArrayBuffer>, flat.width, flat.height), 0, 0);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Không thể xuất ảnh"))), outputFormat, outputFormat === "image/png" ? undefined : quality),
      );
      const base = file.name.replace(/\.[a-z0-9]+$/i, "");
      const outputName = buildOutputFileName(`${base}-goc-${Math.round(view.yaw)}`, outputFormat);
      onExport({
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        originalName: file.name,
        outputName,
        originalSize: file.size,
        outputSize: blob.size,
        width: flat.width,
        height: flat.height,
        mimeType: outputFormat,
        blob,
        url: URL.createObjectURL(blob),
        sourcePreviewUrl: URL.createObjectURL(file),
      });
    } finally {
      setExporting(false);
    }
  };

  const size = EXPORT_SIZES[ratio];

  return (
    <div className="space-y-3">
      <div className="relative mx-auto w-full overflow-hidden rounded-xl border bg-black" style={{ aspectRatio: `${size.width} / ${size.height}`, maxHeight: 520, maxWidth: `${(520 * size.width) / size.height}px` }}>
        <canvas
          ref={wheelRef}
          className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        {loaded.state !== "ready" && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-white/80">
            {loaded.state === "error" ? (status.message ?? "Không thể mở ảnh 360°") : "Đang chuẩn bị ảnh 360°…"}
          </div>
        )}
        <div className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/50 px-2 py-1 text-[11px] text-white">
          Kéo để xoay · cuộn chuột để zoom
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Compass className="h-4 w-4 text-muted-foreground" />
        {QUICK_VIEWS.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => setView((current) => ({ ...current, yaw: item.yaw, pitch: 0 }))}
            className="rounded-full border px-2.5 py-1 font-medium hover:bg-muted"
          >
            {item.label}
          </button>
        ))}
        <button type="button" onClick={() => setView(DEFAULT_VIEW)} className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium hover:bg-muted">
          <RotateCcw className="h-3 w-3" /> Đặt lại
        </button>
        <span className="ml-auto tabular-nums text-muted-foreground">
          Hướng {Math.round(view.yaw)}° · Nghiêng {Math.round(view.pitch)}° · FOV {Math.round(view.fov)}°
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <label className="grid gap-1 text-xs">
          <span className="font-medium text-foreground">Góc nhìn (zoom)</span>
          <input type="range" min={30} max={120} value={Math.round(view.fov)} onChange={(event) => setView((current) => ({ ...current, fov: Number(event.target.value) }))} className="accent-pink-500" />
        </label>
        <label className="grid gap-1 text-xs">
          <span className="font-medium text-foreground">Khung xuất</span>
          <select value={ratio} onChange={(event) => setRatio(event.target.value as ExportRatio)} className="rounded-lg border bg-background px-2 py-1.5">
            {Object.entries(EXPORT_SIZES).map(([key, value]) => (
              <option key={key} value={key}>
                {key} ({value.width}×{value.height})
              </option>
            ))}
          </select>
        </label>
      </div>

      <button
        type="button"
        onClick={exportView}
        disabled={loaded.state !== "ready" || exporting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Camera className="h-4 w-4" />
        {exporting ? "Đang xuất…" : "Chụp góc này thành ảnh"}
      </button>
    </div>
  );
}
