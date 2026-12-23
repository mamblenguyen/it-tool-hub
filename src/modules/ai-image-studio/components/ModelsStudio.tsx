"use client";
// Mô hình & dịch vụ: FLUX trên Cloudflare Workers AI (tạo / sửa ảnh) + mô hình chạy trên trình duyệt (xoá nền, phóng to):
// dung lượng, giấy phép, nguồn, trạng thái trên máy này, xoá khỏi bộ nhớ đệm, hướng dẫn kết nối Cloudflare.
import Link from "@/components/link";
import { useEffect, useState } from "react";
import { Boxes, Cloud, ExternalLink, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/form";
import { CLOUD_MODELS, imagesPerDay } from "../lib/cloud-models";
import { cachedStatus, deleteCached } from "../lib/device";
import { formatBytes, modelBytes, MODELS, type ModelInfo } from "../lib/models";
import type { Quota, StudioConfig } from "../lib/types";
import { CloudStatus } from "./cloud-status";
import { DevicePanel } from "./DevicePanel";
import { ConfirmDialog, Notice, Panel, StudioPage, toast } from "./ui";

const TASK = { background: "Xoá nền", upscale: "Phóng to" } as const;

export function ModelsStudio({ config, isAdmin, quota }: { config: StudioConfig; isAdmin: boolean; quota: Quota | null }) {
  const [status, setStatus] = useState<Record<string, { files: number; total: number; bytes: number }>>({});
  const [confirm, setConfirm] = useState<ModelInfo | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    void Promise.all(MODELS.map(async (m) => [m.id, await cachedStatus(m, config.host)] as const)).then((entries) => alive && setStatus(Object.fromEntries(entries)));
    return () => {
      alive = false;
    };
  }, [config.host, version]);

  return (
    <StudioPage title="Mô hình & dịch vụ" description="Tạo / sửa ảnh dùng FLUX trên Cloudflare Workers AI (miễn phí theo hạn mức ngày). Xoá nền và phóng to dùng mô hình mã nguồn mở chạy ngay trên trình duyệt." icon={<Boxes />} actions={<Button variant="outline" size="sm" onClick={() => setVersion((v) => v + 1)}><RefreshCw /> Kiểm tra lại</Button>}>
      <CloudStatus config={config} quota={quota} isAdmin={isAdmin} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_460px]">
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 pt-1 text-sm font-semibold"><Cloud className="size-4" /> Tạo / sửa ảnh — FLUX miễn phí (Cloudflare) và Gemini trả phí (Google)</h2>
          {CLOUD_MODELS.filter((m) => m.provider === "cloudflare" || config.gemini.enabled).map((m) => (
            <Panel key={m.id}>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{m.name}</h3>
                  <Badge tone="blue">{m.edit ? "Tạo + sửa ảnh" : "Tạo ảnh"}</Badge>
                  {m.provider === "gemini" ? <Badge tone="amber">Trả phí · key riêng của bạn</Badge> : <Badge tone="green">Miễn phí</Badge>}
                  {m.id === config.cloud.defaultModel && <Badge tone="purple">Mặc định</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">{m.description}</p>
                <dl className="grid grid-cols-[150px_minmax(0,1fr)] gap-x-2 gap-y-0.5 pt-1 text-xs">
                  <dt className="text-muted-foreground">Model</dt>
                  <dd className="font-mono">{m.cf}</dd>
                  <dt className="text-muted-foreground">{m.provider === "gemini" ? "Chi phí" : "Miễn phí / ngày (ước tính)"}</dt>
                  <dd>{m.provider === "gemini" ? "Google tính tiền theo ảnh vào tài khoản của key bạn nhập (gói Free của Google không tạo được ảnh)" : `≈ ${imagesPerDay(m.id, 1024, 1024, m.edit ? 1 : 0)} ảnh 1024 px cho cả Hub`}</dd>
                  <dt className="text-muted-foreground">Giấy phép</dt>
                  <dd>{m.license}</dd>
                </dl>
              </div>
            </Panel>
          ))}

          <h2 className="pt-3 text-sm font-semibold">Chạy trên trình duyệt (xoá nền, phóng to)</h2>
          {MODELS.map((m) => {
            const s = status[m.id];
            const installed = s && s.files === s.total;
            return (
              <Panel key={m.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{m.name}</h3>
                      <Badge tone="blue">{TASK[m.task]}</Badge>
                      {installed ? <Badge tone="green">Đã có trên máy</Badge> : <Badge>Tải khi dùng lần đầu</Badge>}
                      {m.task === "background" && config.bgModel === m.id && <Badge tone="purple">Mặc định</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground">{m.description}</p>
                    <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-2 gap-y-0.5 pt-1 text-xs">
                      <dt className="text-muted-foreground">Dung lượng</dt>
                      <dd>{formatBytes(modelBytes(m))}</dd>
                      <dt className="text-muted-foreground">Giấy phép</dt>
                      <dd>
                        <a href={m.licenseUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
                          {m.license} <ExternalLink className="size-3" />
                        </a>
                      </dd>
                      <dt className="text-muted-foreground">Nguồn</dt>
                      <dd>
                        <a href={m.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all underline">
                          {m.sourceUrl.replace("https://", "")} <ExternalLink className="size-3" />
                        </a>
                      </dd>
                    </dl>
                  </div>
                  {s && s.files > 0 && (
                    <Button size="sm" variant="outline" onClick={() => setConfirm(m)}>
                      <Trash2 /> Xoá khỏi máy
                    </Button>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
        <div className="space-y-4">
          <Panel title="Kết nối Cloudflare Workers AI (miễn phí)">
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">
              <li>
                Đăng ký / đăng nhập{" "}
                <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noopener noreferrer" className="underline">
                  dash.cloudflare.com
                </a>{" "}
                (gói Free).
              </li>
              <li>Trang chủ tài khoản → menu ⋯ cạnh tên tài khoản → <b>Copy Account ID</b> (32 ký tự).</li>
              <li>
                <b>Manage account → Account API Tokens → Create Token</b> → chọn mẫu <b>Workers AI</b> (quyền Workers AI Read + Edit) → Create → sao chép token (chỉ hiện một lần).
              </li>
              <li>
                Hub → <b>Quản trị → Cài đặt theo tool → AI Image Studio</b>: dán Account ID và API token → Lưu.
              </li>
            </ol>
            <p className="mt-2 text-xs text-muted-foreground">Gói Free: 10 000 neurons/ngày, đặt lại 7 giờ sáng (giờ VN). Hết hạn mức thì yêu cầu bị từ chối — không phát sinh phí khi bạn không tự nâng cấp lên gói Paid. Token chỉ lưu ở máy chủ Hub.</p>
          </Panel>
          <DevicePanel />
          {isAdmin && (
            <Notice tone="info" title="Cài đặt">
              <p>
                Mô hình mặc định, số ảnh mỗi người mỗi ngày, mô hình xoá nền… ở <Link href="/admin/tool-settings/ai-image-studio">Cài đặt tool → AI Image Studio</Link>.
              </p>
            </Notice>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={!!confirm}
        title={`Xoá ${confirm?.name ?? ""} khỏi máy này?`}
        confirmLabel="Xoá"
        destructive
        onConfirm={async () => {
          if (!confirm) return;
          await deleteCached(confirm, config.host);
          toast("Đã xoá mô hình khỏi bộ nhớ đệm.");
          setVersion((v) => v + 1);
        }}
        onClose={() => setConfirm(null)}
      >
        <p>Giải phóng khoảng {confirm ? formatBytes(modelBytes(confirm)) : ""}. Lần dùng sau sẽ tải lại.</p>
      </ConfirmDialog>
    </StudioPage>
  );
}
