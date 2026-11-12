"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Upload } from "lucide-react";

export function MediaUploader() {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function upload(file: File) {
    const fd = new FormData();
    fd.set("file", file);
    const res = await fetch("/api/admin/media", { method: "POST", body: fd });
    const json = await res.json();
    setMsg(res.ok ? { ok: true, text: `Đã tải lên: ${json.url}` } : { ok: false, text: json.error ?? "Lỗi tải lên" });
    router.refresh();
  }
  return (
    <div>
      <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
        <Upload className="size-4" /> Tải ảnh lên
        <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
      </label>
      <p className="mt-1 text-xs text-muted-foreground">PNG, JPEG, GIF, WebP · tối đa 2MB. Loại file được kiểm tra bằng nội dung thực.</p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-emerald-600" : "text-destructive"}`}>{msg.text}</p>}
    </div>
  );
}
