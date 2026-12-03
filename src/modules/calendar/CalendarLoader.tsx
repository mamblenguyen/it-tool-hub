"use client";

import dynamic from "next/dynamic";

// ssr:false: ngày giờ và ghi chú (localStorage) chỉ có ở trình duyệt, tránh lệch giữa HTML của máy chủ và client
const CalendarView = dynamic(() => import("./CalendarView").then((m) => m.CalendarView), {
  ssr: false,
  loading: () => <div style={{ minHeight: 400, display: "grid", placeItems: "center", opacity: 0.6 }}>Đang mở lịch…</div>,
});

export function CalendarLoader({ variant }: { variant: "hub" | "widget" }) {
  return <CalendarView variant={variant} />;
}
