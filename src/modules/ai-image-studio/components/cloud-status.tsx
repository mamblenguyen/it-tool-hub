"use client";
// Trạng thái dịch vụ tạo ảnh (Cloudflare Workers AI) + hạn mức hôm nay của người dùng.
import Link from "@/components/link";
import { Cloud } from "lucide-react";
import type { Quota, StudioConfig } from "../lib/types";
import { Notice } from "./ui";

export function CloudStatus({ config, quota, isAdmin }: { config: StudioConfig; quota: Quota | null; isAdmin?: boolean }) {
  if (!config.cloud.configured)
    return (
      <Notice tone="warn" title="Chưa kết nối dịch vụ tạo ảnh">
        <p>Tạo / sửa ảnh dùng FLUX qua Cloudflare Workers AI (miễn phí theo hạn mức ngày). Super Admin cần nhập Cloudflare Account ID và API token.</p>
        {isAdmin ? (
          <p>
            Vào <Link href="/admin/tool-settings/ai-image-studio">Cài đặt tool → AI Image Studio</Link> — hướng dẫn tạo token: <Link href="/ai-image-studio/models">Mô hình &amp; dịch vụ</Link>.
          </p>
        ) : (
          <p>Hãy báo Super Admin của Hub.</p>
        )}
      </Notice>
    );
  const left = quota ? Math.max(0, quota.limit - quota.used) : null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/5 px-3 py-2 text-sm">
      <span className="flex items-center gap-2">
        <Cloud className="size-4 text-sky-600" /> Tạo ảnh bằng <b>FLUX</b> trên Cloudflare Workers AI — miễn phí theo hạn mức ngày.
      </span>
      {quota && (
        <span className={left === 0 ? "font-medium text-destructive" : "text-muted-foreground"}>
          Hôm nay còn <b className="text-foreground">{left}</b>/{quota.limit} ảnh
        </span>
      )}
    </div>
  );
}
