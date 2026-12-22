/** Đổi giờ giữa các múi giờ bằng Intl (tự tính giờ mùa hè). Thuần. */

export const ZONES = [
  { id: "Asia/Ho_Chi_Minh", label: "Việt Nam" },
  { id: "Asia/Bangkok", label: "Bangkok" },
  { id: "Asia/Singapore", label: "Singapore" },
  { id: "Asia/Shanghai", label: "Bắc Kinh, Thượng Hải" },
  { id: "Asia/Tokyo", label: "Tokyo" },
  { id: "Asia/Seoul", label: "Seoul" },
  { id: "Asia/Kolkata", label: "Ấn Độ" },
  { id: "Asia/Dubai", label: "Dubai" },
  { id: "Europe/Moscow", label: "Moscow" },
  { id: "Europe/Berlin", label: "Berlin, Paris" },
  { id: "Europe/London", label: "London" },
  { id: "America/New_York", label: "New York (miền Đông Mỹ)" },
  { id: "America/Chicago", label: "Chicago (miền Trung Mỹ)" },
  { id: "America/Los_Angeles", label: "Los Angeles (bờ Tây Mỹ)" },
  { id: "Australia/Sydney", label: "Sydney" },
  { id: "UTC", label: "UTC" },
] as const;

/** Số phút múi giờ đó đi trước UTC tại thời điểm `at`. */
export function offsetMinutes(zone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const wall = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((wall - at.getTime()) / 60_000);
}

/** "2026-12-22T09:30" là giờ trên đồng hồ ở `zone` → thời điểm thật; null nếu chuỗi sai. */
export function zonedToUtc(local: string, zone: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const wall = Date.parse(`${local}:00Z`);
  if (!Number.isFinite(wall)) return null;
  const guess = wall - offsetMinutes(zone, new Date(wall)) * 60_000;
  // tính lại một lần cho đúng quanh lúc đổi giờ mùa hè
  return new Date(wall - offsetMinutes(zone, new Date(guess)) * 60_000);
}

export function formatInZone(at: Date, zone: string) {
  const o = offsetMinutes(zone, at);
  const wall = new Date(at.getTime() + o * 60_000).toISOString();
  return { date: wall.slice(0, 10), time: wall.slice(11, 16), offset: o };
}
