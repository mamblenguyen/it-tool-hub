/** Sổ xe và đồ dùng: hạn giấy tờ, bảo dưỡng, bảo hành. Thuần, dữ liệu là một object JSON theo tài khoản. */
import { addMonths, daysBetween, parseDate, toIso } from "../calculators/dates";

export const DEADLINE_KINDS = ["Đăng kiểm", "Bảo hiểm bắt buộc", "Bảo hiểm thân vỏ", "Phí đường bộ", "Bằng lái", "Khác"] as const;

export type Deadline = { id: string; vehicle: string; kind: string; due: string };
export type Service = { id: string; vehicle: string; date: string; km: number | null; work: string; cost: number; nextDate: string; nextKm: number | null };
export type Warranty = { id: string; item: string; bought: string; months: number; note: string };

export type Book = { updatedAt: string; deadlines: Deadline[]; services: Service[]; warranties: Warranty[] };

export const emptyBook = (): Book => ({ updatedAt: "", deadlines: [], services: [], warranties: [] });
export const MAX_ITEMS = 300;

/** JSON đã lưu → sổ; dữ liệu hỏng hoặc thiếu thì coi như trống. */
export function parseBook(raw: string): Book {
  try {
    const v = JSON.parse(raw) as Partial<Book>;
    const list = <T>(x: unknown) => (Array.isArray(x) ? (x.filter((i) => i && typeof i === "object") as T[]) : []);
    return { updatedAt: String(v.updatedAt ?? ""), deadlines: list<Deadline>(v.deadlines), services: list<Service>(v.services), warranties: list<Warranty>(v.warranties) };
  } catch {
    return emptyBook();
  }
}

export type Status = { daysLeft: number; tone: "red" | "amber" | "green"; text: string };

/** Còn bao nhiêu ngày đến hạn; sắp hạn là trong `soon` ngày. */
export function status(due: string, today: Date, soon = 30): Status | null {
  const d = parseDate(due);
  if (!d) return null;
  const daysLeft = daysBetween(today, d);
  if (daysLeft < 0) return { daysLeft, tone: "red", text: `Quá hạn ${-daysLeft} ngày` };
  return { daysLeft, tone: daysLeft <= soon ? "amber" : "green", text: daysLeft === 0 ? "Hết hạn hôm nay" : `Còn ${daysLeft} ngày` };
}

export function warrantyEnd(w: Pick<Warranty, "bought" | "months">): string | null {
  const d = parseDate(w.bought);
  return d && w.months > 0 && w.months <= 600 ? toIso(addMonths(d, w.months)) : null;
}
