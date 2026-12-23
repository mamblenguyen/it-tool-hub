"use client";
// Tổng quan: số liệu thật từ thư viện + lịch sử tác vụ (IndexedDB của người dùng), thiết bị, lối tắt tới các công cụ.
import { useEffect, useState } from "react";
import Link from "@/components/link";
import { Brush, Eraser, Type, History, Images, Layers, LayoutDashboard, Sparkles, Trash2, Wand, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/form";
import { clearJobs, listImages, listJobs, TOOL_LABEL, type JobRecord } from "../lib/gallery-db";
import type { StudioConfig } from "../lib/types";
import { DevicePanel } from "./DevicePanel";
import { ConfirmDialog, formatMs, Notice, Panel, StudioPage } from "./ui";

const TOOLS = [
  { href: "/ai-image-studio/generate", label: "Tạo ảnh", desc: "Tạo ảnh từ mô tả bằng FLUX / Gemini", icon: Sparkles, gpu: true },
  { href: "/ai-image-studio/edit", label: "Sửa ảnh", desc: "Đổi phong cách, màu, bối cảnh; sửa vùng", icon: Brush, gpu: true },
  { href: "/ai-image-studio/variations", label: "Biến thể", desc: "Nhiều phiên bản từ một ảnh", icon: Layers, gpu: true },
  { href: "/ai-image-studio/background", label: "Xoá nền", desc: "PNG trong suốt, đổi nền", icon: Eraser, gpu: false },
  { href: "/ai-image-studio/upscale", label: "Phóng to", desc: "×2 / ×4, làm nét, khử nhiễu", icon: ZoomIn, gpu: false },
  { href: "/ai-image-studio/text", label: "Sửa chữ trên ảnh", desc: "Đổi chữ trên banner, poster — chính xác, giữ nguyên ảnh", icon: Type, gpu: false },
  { href: "/ai-image-studio/prompt-builder", label: "Prompt Builder", desc: "Ghép prompt từ lựa chọn", icon: Wand, gpu: false },
];

const STATUS = { completed: { label: "Hoàn thành", tone: "green" }, failed: { label: "Thất bại", tone: "red" }, cancelled: { label: "Đã huỷ", tone: "amber" } } as const;

export function OverviewStudio({ userId, config }: { userId: string; config: StudioConfig }) {
  const [images, setImages] = useState<number | null>(null);
  const [jobs, setJobs] = useState<JobRecord[] | null>(null);
  const [confirm, setConfirm] = useState(false);

  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    Promise.all([listImages(userId), listJobs(userId)])
      .then(([imgs, js]) => {
        if (!alive) return;
        setImages(imgs.length);
        setJobs(js);
      })
      .catch(() => {
        if (!alive) return;
        setImages(0);
        setJobs([]);
      });
    return () => {
      alive = false;
    };
  }, [userId, version]);

  const count = (s: JobRecord["status"]) => jobs?.filter((j) => j.status === s).length ?? 0;
  const outputs = jobs?.reduce((s, j) => s + j.outputs, 0) ?? 0;
  const stats = [
    { label: "Ảnh trong thư viện", value: images },
    { label: "Ảnh đã tạo / xử lý", value: jobs ? outputs : null },
    { label: "Tổng tác vụ", value: jobs?.length ?? null },
    { label: "Hoàn thành", value: jobs ? count("completed") : null },
    { label: "Thất bại", value: jobs ? count("failed") : null },
    { label: "Đã huỷ", value: jobs ? count("cancelled") : null },
  ];

  return (
    <StudioPage title="AI Image Studio" description="Tạo, sửa ảnh và tạo biến thể bằng FLUX (Cloudflare Workers AI, miễn phí theo hạn mức ngày); xoá nền, phóng to, sửa chữ chạy ngay trên trình duyệt. Thư viện ảnh lưu trên máy bạn." icon={<LayoutDashboard />}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((s) => (
          <Panel key={s.label} className="p-3">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{s.value ?? "…"}</p>
          </Panel>
        ))}
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">Số liệu của tài khoản bạn trên trình duyệt này (không có tác vụ chạy ngầm trên máy chủ, nên không có hàng đợi chung).</p>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_460px]">
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TOOLS.map((t) => (
              <Link key={t.href} href={t.href} className="group rounded-xl border bg-card p-4 shadow-xs transition-colors outline-none hover:border-fuchsia-400 focus-visible:ring-[3px] focus-visible:ring-ring/50">
                <t.icon className="size-6 text-fuchsia-600 dark:text-fuchsia-300" />
                <p className="mt-2 font-medium">{t.label}</p>
                <p className="text-sm text-muted-foreground">{t.desc}</p>
                <p className="mt-2 text-xs text-muted-foreground">{t.gpu ? (config.cloud.configured ? "FLUX trên Cloudflare (miễn phí theo hạn mức)" : "Chưa cấu hình Cloudflare") : "Chạy ngay trên trình duyệt"}</p>
              </Link>
            ))}
          </div>

          <Panel
            title="Lịch sử tác vụ"
            aside={
              jobs && jobs.length > 0 ? (
                <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>
                  <Trash2 /> Xoá lịch sử
                </Button>
              ) : (
                <History className="size-4 text-muted-foreground" />
              )
            }
          >
            {jobs === null ? (
              <p className="text-sm text-muted-foreground">Đang tải…</p>
            ) : jobs.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có tác vụ nào. Mỗi lần tạo / xử lý ảnh sẽ được ghi ở đây.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="py-1.5 pr-2 font-medium">Thời điểm</th>
                      <th className="py-1.5 pr-2 font-medium">Công cụ</th>
                      <th className="py-1.5 pr-2 font-medium">Nội dung</th>
                      <th className="py-1.5 pr-2 font-medium">Trạng thái</th>
                      <th className="py-1.5 pr-2 font-medium">Thời gian</th>
                      <th className="py-1.5 font-medium">Thiết bị</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.slice(0, 60).map((j) => (
                      <tr key={j.id} className="border-t align-top">
                        <td className="py-1.5 pr-2 whitespace-nowrap">{new Date(j.startedAt).toLocaleString("vi-VN")}</td>
                        <td className="py-1.5 pr-2 whitespace-nowrap">{TOOL_LABEL[j.tool]}</td>
                        <td className="max-w-[320px] py-1.5 pr-2">
                          <p className="truncate" title={j.summary}>
                            {j.summary}
                          </p>
                          {j.error && <p className="line-clamp-2 text-xs text-destructive">{j.error}</p>}
                        </td>
                        <td className="py-1.5 pr-2">
                          <Badge tone={STATUS[j.status].tone}>{STATUS[j.status].label}</Badge>
                        </td>
                        <td className="py-1.5 pr-2 whitespace-nowrap">{formatMs(j.durationMs)}</td>
                        <td className="py-1.5 whitespace-nowrap">{j.device === "webgpu" ? "GPU" : j.device === "wasm" ? "CPU" : j.device === "cloudflare" ? "Cloudflare" : j.device === "canvas" ? "Trình duyệt" : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
        <div className="space-y-4">
          <DevicePanel />
          <Notice tone="info" title="Chi phí">
            <p>Tạo / sửa ảnh dùng gói Free của Cloudflare Workers AI: 10 000 neurons mỗi ngày cho cả Hub; hết hạn mức thì báo lỗi, không tự tính tiền. Xoá nền / phóng to chạy trên máy bạn (tải mô hình ~0.3 GB một lần).</p>
          </Notice>
          <Link href="/ai-image-studio/gallery" className="flex items-center gap-2 text-sm underline">
            <Images className="size-4" /> Mở thư viện ảnh
          </Link>
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        title="Xoá toàn bộ lịch sử tác vụ?"
        confirmLabel="Xoá lịch sử"
        destructive
        onConfirm={async () => {
          await clearJobs(userId);
          setVersion((v) => v + 1);
        }}
        onClose={() => setConfirm(false)}
      >
        <p>Chỉ xoá nhật ký tác vụ; ảnh trong thư viện vẫn giữ nguyên.</p>
      </ConfirmDialog>
    </StudioPage>
  );
}
