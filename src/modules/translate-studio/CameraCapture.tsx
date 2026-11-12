"use client";

// Chụp ảnh trực tiếp từ camera để OCR + dịch (365 Translate Studio). Chạy hoàn toàn trên trình duyệt, ảnh không gửi đi đâu.
// - getUserMedia: xem trước camera sau (điện thoại) / webcam, chụp đúng độ phân giải thật của khung hình.
// - Dự phòng khi trình duyệt không hỗ trợ / bị chặn: <input capture> mở ứng dụng camera của điện thoại.
// Cần HTTPS (hoặc localhost) và header Permissions-Policy cho phép camera=(self) (next.config.ts).
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Loader2, RefreshCw, X } from "lucide-react";

type Facing = "environment" | "user";

/** Ảnh lớn làm OCR chậm mà không chính xác hơn: giới hạn cạnh dài ~2400px. */
const MAX_SIDE = 2400;

function cameraError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Bạn đã chặn quyền camera. Bấm biểu tượng ổ khoá cạnh thanh địa chỉ → cho phép Camera, rồi thử lại.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Không tìm thấy camera trên thiết bị này.";
  if (name === "NotReadableError") return "Camera đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại.";
  return "Không mở được camera. Hãy dùng nút \"Mở camera điện thoại\" hoặc tải ảnh lên.";
}

export function CameraCapture({ busy, onCapture, onClose }: { busy: boolean; onCapture: (image: HTMLCanvasElement) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<Facing>("environment");
  // Chỉ hiển thị sau khi người dùng bấm mở camera (không render ở server), nên đọc navigator ngay được.
  const [state, setState] = useState<"starting" | "live" | "error" | "unsupported">(() => ("mediaDevices" in navigator && typeof navigator.mediaDevices.getUserMedia === "function" ? "starting" : "unsupported"));
  const [error, setError] = useState("");
  const [cameraCount, setCameraCount] = useState(0);
  const [flash, setFlash] = useState(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    if (!("mediaDevices" in navigator) || typeof navigator.mediaDevices.getUserMedia !== "function") return;
    let cancelled = false;
    (async () => {
      try {
        stop();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        if (!cancelled) {
          setCameraCount(devices.filter((d) => d.kind === "videoinput").length);
          setState("live");
        }
      } catch (e) {
        if (!cancelled) {
          setError(cameraError(e));
          setState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [facing, stop]);

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setFlash(true);
    setTimeout(() => setFlash(false), 150);
    onCapture(canvas);
  };

  /** Ảnh từ ứng dụng camera của điện thoại (dự phòng) → canvas, cùng đường xử lý với ảnh chụp trực tiếp. */
  const fromPhoto = async (file: File | undefined) => {
    if (!file) return;
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return setError("Không đọc được ảnh vừa chụp.");
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    onCapture(canvas);
  };

  const button = "inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <div className="space-y-3 rounded-2xl border bg-muted/20 p-3">
      <div className="relative overflow-hidden rounded-xl bg-black">
        <video ref={videoRef} playsInline muted autoPlay className={`aspect-[4/3] w-full object-contain ${facing === "user" ? "-scale-x-100" : ""} ${state === "live" ? "" : "invisible"}`} />
        {/* khung gợi ý căn chữ */}
        {state === "live" && <div className="pointer-events-none absolute inset-[8%] rounded-lg border-2 border-dashed border-white/50" />}
        {flash && <div className="absolute inset-0 bg-white/70" />}
        {state !== "live" && (
          <div className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-white/80">
            {state === "starting" ? (
              <span className="inline-flex items-center gap-2"><Loader2 className="size-4 animate-spin" /> Đang mở camera...</span>
            ) : (
              <span className="inline-flex flex-col items-center gap-2"><CameraOff className="size-6" /> {state === "unsupported" ? "Trình duyệt này không mở được camera trực tiếp." : error}</span>
            )}
          </div>
        )}
      </div>

      <p className="text-xs text-muted-foreground">Đặt chữ nằm gọn trong khung, đủ sáng, giữ máy thẳng và yên. Ảnh chỉ xử lý trên máy bạn.</p>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={capture} disabled={state !== "live" || busy} className="inline-flex items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />} {busy ? "Đang đọc chữ..." : "Chụp & đọc chữ"}
        </button>
        {cameraCount > 1 && (
          <button type="button" onClick={() => { setState("starting"); setFacing((f) => (f === "environment" ? "user" : "environment")); }} disabled={busy} className={button}>
            <RefreshCw className="size-4" /> Đổi camera
          </button>
        )}
        <label className={`${button} cursor-pointer`}>
          <Camera className="size-4" /> Mở camera điện thoại
          <input type="file" accept="image/*" capture="environment" className="hidden" disabled={busy} onChange={(e) => { void fromPhoto(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <button type="button" onClick={() => { stop(); onClose(); }} className={`${button} ml-auto`}>
          <X className="size-4" /> Đóng camera
        </button>
      </div>
    </div>
  );
}
