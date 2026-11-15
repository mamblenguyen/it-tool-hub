"use client";
// Thông tin thiết bị (dùng cho xoá nền / phóng to chạy trên trình duyệt) do trình duyệt cung cấp (không ước đoán / không tạo số liệu giả). Trình duyệt KHÔNG cho trang web
// đọc VRAM đang dùng, nhiệt độ hay % tải GPU — những mục đó hiện "không khả dụng".
import { useState } from "react";
import { Cpu, HardDrive, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/form";
import { requestPersist, useDevice } from "../lib/device";
import { formatBytes } from "../lib/models";
import { Panel, toast } from "./ui";

const NA = <span className="text-muted-foreground">không khả dụng trên trình duyệt</span>;

export function DevicePanel() {
  const device = useDevice();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  if (!device) return <Panel title="Thiết bị">Đang kiểm tra…</Panel>;
  const isPersisted = persisted ?? device.persisted;
  const rows: [string, React.ReactNode][] = [
    ["WebGPU", device.webgpu ? <Badge tone="green">Có</Badge> : <span className="text-destructive">{device.reason ?? "Không"}</span>],
    ["Card đồ hoạ", device.vendor ? `${device.vendor}${device.architecture ? ` · ${device.architecture}` : ""}${device.description ? ` · ${device.description}` : ""}` : NA],
    ["Bộ đệm GPU tối đa", device.maxBufferMB ? `${device.maxBufferMB} MB / buffer` : NA],
    ["VRAM đang dùng / nhiệt độ / % tải", NA],
    ["RAM (ước lượng của trình duyệt)", device.memoryGB ? `≥ ${device.memoryGB} GB` : NA],
    ["CPU", device.cores ? `${device.cores} luồng` : NA],
    ["Trình duyệt", device.browser],
    ["Bộ nhớ trình duyệt", device.storage ? `${formatBytes(device.storage.usage)} đã dùng / cho phép ${formatBytes(device.storage.quota)}` : NA],
  ];
  return (
    <Panel title="Thiết bị của bạn" aside={<Cpu className="size-4 text-muted-foreground" />}>
      <dl className="grid grid-cols-[minmax(0,180px)_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 break-words">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
        {isPersisted ? (
          <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="size-4" /> Mô hình được giữ lâu dài (không bị trình duyệt tự xoá khi ổ đầy)
          </span>
        ) : (
          <>
            <HardDrive className="size-4 text-muted-foreground" />
            <span className="text-muted-foreground">Trình duyệt có thể tự xoá mô hình khi ổ đĩa đầy.</span>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                const ok = await requestPersist();
                setPersisted(ok);
                toast(ok ? "Đã bật lưu trữ lâu dài." : "Trình duyệt chưa cho phép (thường tự cho phép khi bạn cài app Hub hoặc dùng thường xuyên).", ok ? "ok" : "info");
              }}
            >
              Giữ mô hình lâu dài
            </Button>
          </>
        )}
      </div>
    </Panel>
  );
}
