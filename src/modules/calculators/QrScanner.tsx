"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/form";
import { readQr } from "./qr-content";
import { card, Line, Note, vnd } from "./ui";

/** Vẽ ảnh / khung hình vào canvas (thu về tối đa `max` điểm ảnh) rồi tìm mã QR. */
function decode(source: CanvasImageSource, width: number, height: number, canvas: HTMLCanvasElement, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !canvas.width || !canvas.height) return "";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data ?? "";
}

function Copy({ value, label = "Chép" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button type="button" variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true), () => setCopied(false))}>
      {copied ? "Đã chép" : label}
    </Button>
  );
}

function Result({ value }: { value: string }) {
  const content = readQr(value);
  return (
    <section role="status" className={`${card} space-y-3`}>
      {content.kind === "url" && (
        <>
          <h2 className="font-semibold">Liên kết tới {content.host}</h2>
          <p className="break-all text-sm">{content.url}</p>
          <Note>Kiểm tra đúng tên miền trước khi mở. Mã QR dán đè nơi công cộng là cách lừa đảo thường gặp.</Note>
          <div className="flex gap-2">
            <Button asChild size="sm"><a href={content.url} target="_blank" rel="noopener noreferrer">Mở liên kết</a></Button>
            <Copy value={content.url} />
          </div>
        </>
      )}
      {content.kind === "bank" && (
        <>
          <h2 className="font-semibold">Mã chuyển khoản</h2>
          <div>
            <Line label="Ngân hàng" value={content.bank} />
            <Line label="Số tài khoản" value={content.account} />
            {content.name && <Line label="Tên" value={content.name} />}
            {content.amount > 0 && <Line label="Số tiền" value={vnd(content.amount)} />}
            {content.note && <Line label="Nội dung" value={content.note} />}
          </div>
          <Note>Đối chiếu tên chủ tài khoản trong app ngân hàng trước khi chuyển tiền.</Note>
          <Copy value={content.account} label="Chép số tài khoản" />
        </>
      )}
      {content.kind === "wifi" && (
        <>
          <h2 className="font-semibold">Mạng Wi-Fi</h2>
          <div>
            <Line label="Tên mạng" value={content.ssid} />
            {content.password && <Line label="Mật khẩu" value={content.password} />}
          </div>
          {content.password && <Copy value={content.password} label="Chép mật khẩu" />}
        </>
      )}
      {content.kind === "phone" && (
        <>
          <h2 className="font-semibold">Số điện thoại {content.phone}</h2>
          <Button asChild size="sm"><a href={`tel:${content.phone}`}>Gọi</a></Button>
        </>
      )}
      {content.kind === "text" && (
        <>
          <h2 className="font-semibold">Nội dung</h2>
          <p className="whitespace-pre-wrap break-all text-sm">{value}</p>
          <Copy value={value} />
        </>
      )}
    </section>
  );
}

export function QrScanner() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef(0);
  const run = useRef(0); // tăng lên mỗi lần dừng, để yêu cầu camera đến muộn bị bỏ
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");

  const stop = useCallback(() => {
    run.current++;
    window.clearTimeout(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setScanning(false);
  }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    stop();
    const mine = run.current;
    setError("");
    setResult("");
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      if (mine !== run.current || !video.current) return media.getTracks().forEach((t) => t.stop());
      stream.current = media;
      video.current.srcObject = media;
      await video.current.play();
      setScanning(true);
      const canvas = document.createElement("canvas");
      const tick = () => {
        const v = video.current;
        if (mine !== run.current || !v) return;
        const found = v.readyState >= 2 ? decode(v, v.videoWidth, v.videoHeight, canvas, 800) : "";
        if (found) {
          setResult(found);
          stop();
        } else timer.current = window.setTimeout(tick, 150);
      };
      tick();
    } catch {
      stop();
      setError("Không mở được camera. Hãy cho phép quyền camera, hoặc chọn ảnh có mã QR bên dưới.");
    }
  };

  const fromFile = async (file: File | undefined) => {
    if (!file) return;
    stop();
    setError("");
    setResult("");
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      // mã nhỏ trong ảnh lớn và mã lớn trong ảnh nét hợp với các cỡ khác nhau
      const found = [1200, 800, 2000].reduce((text, max) => text || decode(bitmap, bitmap.width, bitmap.height, canvas, max), "");
      bitmap.close();
      if (found) setResult(found);
      else setError("Không thấy mã QR trong ảnh. Thử ảnh rõ hơn hoặc cắt sát mã.");
    } catch {
      setError("Không đọc được ảnh này.");
    }
  };

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void start()}>{result ? "Quét mã khác" : "Bật camera để quét"}</Button>
          {scanning && <Button type="button" variant="outline" onClick={stop}>Tắt camera</Button>}
        </div>
        <video ref={video} muted playsInline aria-label="Hình từ camera" className={`w-full max-w-md rounded-lg border bg-black ${scanning ? "" : "hidden"}`} />
        <div>
          <Label htmlFor="qr-file">Hoặc chọn ảnh, ảnh chụp màn hình có mã QR</Label>
          <input id="qr-file" type="file" accept="image/*" className="mt-1 block w-full text-sm" onChange={(e) => { void fromFile(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </section>
      {result && <Result key={result} value={result} />}
      <Note>Ảnh và hình camera được xử lý ngay trên máy bạn, không gửi lên máy chủ.</Note>
    </div>
  );
}
