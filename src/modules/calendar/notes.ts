/**
 * Ghi chú + nhắc việc của lịch. Lưu trong localStorage của trình duyệt / app desktop (không qua máy chủ),
 * nên trang widget công khai không chứa dữ liệu riêng của ai.
 */
export type Note = {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  text: string;
  /** HH:mm — để trống thì nhắc lúc 08:00 nếu bật nhắc */
  time: string | null;
  notify: boolean;
  done: boolean;
};

export type CalendarData = {
  version: 1;
  notes: Note[];
  /** id ghi chú đã nhắc rồi (để không nhắc lặp lại) */
  fired: Record<string, true>;
  /** độ đậm của nền các ô lịch (widget trong suốt cần chỉnh được) */
  opacity: number;
};

export const STORAGE_KEY = "calendar:v1";
export const DEFAULT_REMIND_TIME = "08:00";
export const MAX_NOTE_LENGTH = 300;
/** Chỉ nhắc những ghi chú đến hạn trong vòng ngần này giờ (mở máy muộn vẫn thấy, nhưng không nhắc chuyện của tuần trước) */
export const REMIND_WINDOW_HOURS = 24;

export const defaults = (): CalendarData => ({ version: 1, notes: [], fired: {}, opacity: 0.55 });

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function cleanNote(raw: unknown): Note | null {
  if (!raw || typeof raw !== "object") return null;
  const n = raw as Record<string, unknown>;
  if (typeof n.id !== "string" || !n.id || typeof n.date !== "string" || !DATE_RE.test(n.date)) return null;
  if (typeof n.text !== "string" || !n.text.trim()) return null;
  const time = typeof n.time === "string" && TIME_RE.test(n.time) ? n.time : null;
  return { id: n.id.slice(0, 64), date: n.date, text: n.text.slice(0, MAX_NOTE_LENGTH), time, notify: n.notify === true, done: n.done === true };
}

/** Đọc dữ liệu đã lưu; hỏng hoặc sai định dạng thì quay về mặc định, từng ghi chú sai bị bỏ qua. */
export function parseCalendar(raw: string | null): CalendarData {
  try {
    const value = JSON.parse(raw ?? "");
    if (value?.version !== 1 || !Array.isArray(value.notes)) return defaults();
    const notes = (value.notes as unknown[]).map(cleanNote).filter((n): n is Note => n !== null);
    const ids = new Set(notes.map((n) => n.id));
    const fired: Record<string, true> = {};
    if (value.fired && typeof value.fired === "object") for (const id of Object.keys(value.fired)) if (ids.has(id)) fired[id] = true;
    const opacity = typeof value.opacity === "number" && value.opacity >= 0.1 && value.opacity <= 1 ? value.opacity : defaults().opacity;
    return { version: 1, notes, fired, opacity };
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

/** Thời điểm nhắc của một ghi chú, theo giờ địa phương */
export function dueAt(note: Note): Date {
  const [y, m, d] = note.date.split("-").map(Number);
  const [hh, mm] = (note.time ?? DEFAULT_REMIND_TIME).split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

/** Các ghi chú đã đến giờ nhắc mà chưa nhắc */
export function dueReminders(notes: readonly Note[], fired: Readonly<Record<string, true>>, now: Date): Note[] {
  const windowMs = REMIND_WINDOW_HOURS * 3600_000;
  return notes.filter((n) => {
    if (!n.notify || n.done || fired[n.id]) return false;
    const age = now.getTime() - dueAt(n).getTime();
    return age >= 0 && age <= windowMs;
  });
}

/** Ghi chú trong một ngày, sắp theo giờ (không có giờ xếp trước) */
export function notesOn(notes: readonly Note[], key: string): Note[] {
  return notes.filter((n) => n.date === key).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "") || a.text.localeCompare(b.text));
}

/** Gộp ghi chú nhập từ file vào dữ liệu hiện có (trùng id thì giữ bản trong file) */
export function mergeNotes(current: CalendarData, imported: CalendarData): CalendarData {
  const byId = new Map(current.notes.map((n) => [n.id, n]));
  for (const n of imported.notes) byId.set(n.id, n);
  return { ...current, notes: [...byId.values()] };
}
