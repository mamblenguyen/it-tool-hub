import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(d: Date | string): string {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(d));
}

/** "dd/mm" (giờ Việt Nam) — tính ở server để hiển thị giống nhau trên server và trình duyệt. */
export function formatDayMonth(d: Date | string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }).formatToParts(new Date(d));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")}`;
}

/** Ngày cập nhật mới nhất trong số các mục, hoặc undefined nếu rỗng. */
export function latestDate(dates: (Date | string)[]): Date | undefined {
  const t = dates.map((d) => new Date(d).getTime()).filter((n) => !Number.isNaN(n));
  return t.length ? new Date(Math.max(...t)) : undefined;
}
