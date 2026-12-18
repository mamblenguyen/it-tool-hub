"use client";

import { useSyncExternalStore } from "react";

/** Mỗi giây báo một lần. Giá trị là "giây thứ mấy kể từ 1970", nên cùng một giây thì không vẽ lại. */
function subscribe(onTick: () => void) {
  const id = setInterval(onTick, 250);
  return () => clearInterval(id);
}
const snapshot = () => Math.floor(Date.now() / 1000);
// Máy chủ không biết giờ của người xem: vẽ khung trống trước, trình duyệt điền số sau khi tải xong (tránh lệch khi hydrate).
const serverSnapshot = () => null;

const pad = (n: number) => String(n).padStart(2, "0");

/** Giờ, phút, giây theo giờ Việt Nam (UTC+7), không phụ thuộc múi giờ của máy. */
export function vnClock(seconds: number) {
  const s = (((seconds + 7 * 3600) % 86_400) + 86_400) % 86_400;
  return { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export function partOfDay(hour: number): string {
  if (hour < 5) return "Khuya";
  if (hour < 11) return "Buổi sáng";
  if (hour < 13) return "Buổi trưa";
  if (hour < 18) return "Buổi chiều";
  if (hour < 22) return "Buổi tối";
  return "Đêm khuya";
}

function Digits({ value }: { value: string | null }) {
  return (
    <span className="grid h-14 w-[2.4ch] place-items-center rounded-lg border bg-background/70 text-4xl font-bold tabular-nums shadow-inner backdrop-blur sm:h-16 sm:text-5xl" aria-hidden>
      {value ?? "--"}
    </span>
  );
}

/** Đồng hồ giờ:phút:giây chạy trực tiếp, hiển thị theo giờ Việt Nam. */
export function LiveClock() {
  const now = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const t = now === null ? null : vnClock(now);
  const label = t ? `${pad(t.h)} giờ ${pad(t.m)} phút ${pad(t.s)} giây` : "Đang lấy giờ";
  return (
    <div className="flex flex-col items-start gap-2 sm:items-end" role="timer" aria-label={label}>
      <div className="flex items-center gap-1.5 font-mono">
        <Digits value={t ? pad(t.h) : null} />
        <span className="animate-pulse pb-1 text-3xl font-bold text-primary sm:text-4xl" aria-hidden>:</span>
        <Digits value={t ? pad(t.m) : null} />
        <span className="animate-pulse pb-1 text-3xl font-bold text-primary sm:text-4xl" aria-hidden>:</span>
        <Digits value={t ? pad(t.s) : null} />
      </div>
      <p className="text-xs text-muted-foreground">{t ? partOfDay(t.h) : "\u00A0"} · Giờ Việt Nam (GMT+7)</p>
    </div>
  );
}
