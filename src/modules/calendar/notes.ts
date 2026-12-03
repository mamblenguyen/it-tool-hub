/**
 * Ghi chú + nhắc việc của lịch. Lưu trong localStorage của trình duyệt / app desktop (không qua máy chủ),
 * nên trang widget công khai không chứa dữ liệu riêng của ai.
 */
import { keyOf } from "./grid";
import { DEFAULT_THEME, isThemeId, type ThemeId } from "./themes";

/** Thứ tự cũng là thứ tự ưu tiên khi xếp trong ngày: quan trọng lên đầu, hằng ngày xuống cuối */
export const CATEGORIES = ["important", "work", "normal", "personal", "daily"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_META: Record<Category, { label: string; icon: string; hint: string }> = {
  important: { label: "Quan trọng", icon: "!", hint: "Việc gấp, không được quên" },
  work: { label: "Công việc", icon: "#", hint: "Họp, deadline, việc ở cơ quan" },
  normal: { label: "Thường", icon: "-", hint: "Ghi chú bình thường" },
  personal: { label: "Cá nhân", icon: "@", hint: "Sinh nhật, gia đình, bạn bè" },
  daily: { label: "Hằng ngày", icon: "~", hint: "Lặp lại mỗi ngày kể từ ngày được tạo" },
};

export type Note = {
  id: string;
  /** YYYY-MM-DD. Với việc hằng ngày: ngày bắt đầu lặp */
  date: string;
  text: string;
  /** HH:mm — để trống thì nhắc lúc 08:00 nếu bật nhắc */
  time: string | null;
  notify: boolean;
  /** Đã xong (không áp dụng cho việc hằng ngày, xem doneOn) */
  done: boolean;
  category: Category;
  /** Việc hằng ngày: các ngày đã tick xong */
  doneOn: string[];
};

export type CalendarData = {
  version: 1;
  notes: Note[];
  /** Đã nhắc rồi, để không nhắc lặp lại. Khoá: id ghi chú, hoặc "id@YYYY-MM-DD" cho việc hằng ngày */
  fired: Record<string, true>;
  /** độ đậm của nền các ô lịch (widget trong suốt cần chỉnh được) */
  opacity: number;
  /** theme màu + ảnh nền đi kèm */
  theme: ThemeId;
  /** hiện ảnh nền của theme (tắt: nền đặc ở hub, trong suốt ở widget để lộ hình nền của máy) */
  wallpaper: boolean;
  /** app desktop: đổi luôn hình nền màn hình Windows theo theme */
  desktopWallpaper: boolean;
};

export const STORAGE_KEY = "calendar:v1";
export const DEFAULT_REMIND_TIME = "08:00";
export const MAX_NOTE_LENGTH = 300;
/** Chỉ nhắc những ghi chú đến hạn trong vòng ngần này giờ (mở máy muộn vẫn thấy, nhưng không nhắc chuyện của tuần trước) */
export const REMIND_WINDOW_HOURS = 24;
const MAX_DONE_DAYS = 120;
const FIRED_KEEP_DAYS = 14;

export const defaults = (): CalendarData => ({ version: 1, notes: [], fired: {}, opacity: 0.72, theme: DEFAULT_THEME, wallpaper: true, desktopWallpaper: false });

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const isCategory = (v: unknown): v is Category => typeof v === "string" && (CATEGORIES as readonly string[]).includes(v);

function cleanNote(raw: unknown): Note | null {
  if (!raw || typeof raw !== "object") return null;
  const n = raw as Record<string, unknown>;
  if (typeof n.id !== "string" || !n.id || typeof n.date !== "string" || !DATE_RE.test(n.date)) return null;
  if (typeof n.text !== "string" || !n.text.trim()) return null;
  const time = typeof n.time === "string" && TIME_RE.test(n.time) ? n.time : null;
  const doneOn = Array.isArray(n.doneOn) ? (n.doneOn as unknown[]).filter((d): d is string => typeof d === "string" && DATE_RE.test(d)).sort().slice(-MAX_DONE_DAYS) : [];
  return {
    id: n.id.slice(0, 64),
    date: n.date,
    text: n.text.slice(0, MAX_NOTE_LENGTH),
    time,
    notify: n.notify === true,
    done: n.done === true,
    // dữ liệu lưu trước khi có phân loại không có trường này → coi là "Thường"
    category: isCategory(n.category) ? n.category : "normal",
    doneOn,
  };
}

/** Đọc dữ liệu đã lưu; hỏng hoặc sai định dạng thì quay về mặc định, từng ghi chú sai bị bỏ qua. */
export function parseCalendar(raw: string | null, now: Date = new Date()): CalendarData {
  try {
    const value = JSON.parse(raw ?? "");
    if (value?.version !== 1 || !Array.isArray(value.notes)) return defaults();
    const notes = (value.notes as unknown[]).map(cleanNote).filter((n): n is Note => n !== null);
    const ids = new Set(notes.map((n) => n.id));
    const oldest = keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - FIRED_KEEP_DAYS));
    const fired: Record<string, true> = {};
    if (value.fired && typeof value.fired === "object") {
      for (const key of Object.keys(value.fired)) {
        const [id, date] = key.split("@");
        if (ids.has(id) && (!date || date >= oldest)) fired[key] = true;
      }
    }
    const opacity = typeof value.opacity === "number" && value.opacity >= 0.1 && value.opacity <= 1 ? value.opacity : defaults().opacity;
    return { version: 1, notes, fired, opacity, theme: isThemeId(value.theme) ? value.theme : DEFAULT_THEME, wallpaper: value.wallpaper !== false, desktopWallpaper: value.desktopWallpaper === true };
  } catch {
    return defaults();
  }
}

export const loadCalendar = (): CalendarData => (typeof window === "undefined" ? defaults() : parseCalendar(localStorage.getItem(STORAGE_KEY)));

export function saveCalendar(data: CalendarData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* bộ nhớ đầy hoặc bị chặn — bỏ qua, dữ liệu vẫn còn trong phiên */
  }
}

export const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);

export const isDaily = (note: Note) => note.category === "daily";

/** Ghi chú có xuất hiện trong ngày `key` không (việc hằng ngày: mọi ngày từ ngày bắt đầu) */
export const occursOn = (note: Note, key: string) => (isDaily(note) ? key >= note.date : note.date === key);

/** Đã xong trong ngày `key` chưa */
export const isDone = (note: Note, key: string) => (isDaily(note) ? note.doneOn.includes(key) : note.done);

/** Phần cần sửa trên ghi chú khi tick/bỏ tick "xong" trong ngày `key` */
export function doneChange(note: Note, key: string, done: boolean): Partial<Note> {
  if (!isDaily(note)) return { done };
  const rest = note.doneOn.filter((d) => d !== key);
  return { doneOn: (done ? [...rest, key] : rest).sort().slice(-MAX_DONE_DAYS) };
}

/** Thời điểm nhắc của một ghi chú trong ngày `key` (YYYY-MM-DD), theo giờ địa phương */
export function dueAt(note: Note, key: string = note.date): Date {
  const [y, m, d] = key.split("-").map(Number);
  const [hh, mm] = (note.time ?? DEFAULT_REMIND_TIME).split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

export type Reminder = { note: Note; /** ngày xảy ra lần nhắc này */ date: string; /** khoá lưu trong `fired` */ key: string };

/** Các lần nhắc đã đến giờ mà chưa nhắc. Ghi chú một lần: xét hôm nay và hôm qua (không sót việc cuối ngày). Việc hằng ngày: chỉ hôm nay. */
export function dueReminders(notes: readonly Note[], fired: Readonly<Record<string, true>>, now: Date): Reminder[] {
  const windowMs = REMIND_WINDOW_HOURS * 3600_000;
  const today = keyOf(now);
  const yesterday = keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const out: Reminder[] = [];
  for (const note of notes) {
    if (!note.notify) continue;
    for (const date of isDaily(note) ? [today] : [today, yesterday]) {
      if (!occursOn(note, date) || isDone(note, date)) continue;
      const key = isDaily(note) ? `${note.id}@${date}` : note.id;
      if (fired[key] || out.some((r) => r.key === key)) continue;
      const age = now.getTime() - dueAt(note, date).getTime();
      if (age >= 0 && age <= windowMs) out.push({ note, date, key });
    }
  }
  return out;
}

/** Ghi chú của một ngày: quan trọng trước, rồi theo giờ (không có giờ xếp trước) */
export function notesOn(notes: readonly Note[], key: string): Note[] {
  return notes
    .filter((n) => occursOn(n, key))
    .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || (a.time ?? "").localeCompare(b.time ?? "") || a.text.localeCompare(b.text));
}

/** Bỏ các khoá "đã nhắc" của một ghi chú (để nhắc lại khi đổi giờ / bật lại nhắc) */
export function withoutFired(fired: Readonly<Record<string, true>>, id: string): Record<string, true> {
  return Object.fromEntries(Object.entries(fired).filter(([key]) => key.split("@")[0] !== id)) as Record<string, true>;
}

/** Gộp ghi chú nhập từ file vào dữ liệu hiện có (trùng id thì giữ bản trong file) */
export function mergeNotes(current: CalendarData, imported: CalendarData): CalendarData {
  const byId = new Map(current.notes.map((n) => [n.id, n]));
  for (const n of imported.notes) byId.set(n.id, n);
  return { ...current, notes: [...byId.values()] };
}
