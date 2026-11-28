"use client";

import { useEffect, useState } from "react";

/** Đồng hồ giờ Việt Nam chạy từng giây + thời gian phiên đang mở. Chỉ hiện sau khi trang nạp xong để không lệch giữa server và trình duyệt. */
export function HxClock() {
  const [now, setNow] = useState<Date | null>(null);
  const [start] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  if (!now) return <span className="hx-num text-2xl font-bold opacity-0 md:text-3xl">00:00:00</span>;
  const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Ho_Chi_Minh" }).format(now);
  const s = Math.floor((now.getTime() - start) / 1000);
  const up = `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-4">
      <span className="hx-num text-2xl font-bold text-[var(--hx-green)] md:text-3xl">{time}</span>
      <span className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">GMT+7 · phiên {up}</span>
    </span>
  );
}
