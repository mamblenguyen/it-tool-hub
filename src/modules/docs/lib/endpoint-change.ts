/** Labels and colours for endpoint change states. Safe for client components (no server imports). */

export type ChangeKind = "INITIAL" | "NEW" | "UPDATED" | "DEPRECATED" | "REMOVED";
export type Tone = "muted" | "green" | "amber" | "red" | "blue";

/** How long the "Mới" / "Cập nhật" marks stay in the sidebar after an import. */
export const RECENT_DAYS = 30;

export const CHANGE_META: Record<Exclude<ChangeKind, "INITIAL">, { label: string; short: string; tone: Tone; hint: string }> = {
  NEW: { label: "Mới", short: "MỚI", tone: "green", hint: "Endpoint mới thêm: FE có thể bắt đầu tích hợp." },
  UPDATED: { label: "Cập nhật", short: "SỬA", tone: "blue", hint: "Endpoint đã có, nội dung thay đổi: xem danh sách thay đổi." },
  DEPRECATED: { label: "Deprecated", short: "CŨ", tone: "amber", hint: "Vẫn chạy nhưng sắp bỏ: nên chuyển sang API thay thế." },
  REMOVED: { label: "Đã gỡ", short: "GỠ", tone: "red", hint: "Không còn dùng được: xóa lời gọi API này ở FE." },
};

export const BREAKING_META = { label: "Breaking", tone: "red" as Tone, hint: "Thay đổi phá vỡ: code FE hiện tại có thể lỗi nếu không sửa." };

export type StoredNote = { text: string; breaking?: boolean };

/** Reads the changeNotes JSON column defensively (it may hold plain strings from older imports). */
export function readNotes(value: unknown): StoredNote[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((n) => (typeof n === "string" ? { text: n } : n && typeof n === "object" && typeof (n as StoredNote).text === "string" ? { text: (n as StoredNote).text, breaking: (n as StoredNote).breaking === true } : null))
    .filter((n): n is StoredNote => !!n);
}

export function isRecent(date: Date | string | null | undefined, now = Date.now()): boolean {
  if (!date) return false;
  const t = new Date(date).getTime();
  return Number.isFinite(t) && now - t <= RECENT_DAYS * 24 * 60 * 60 * 1000;
}

/** The mark to show next to an endpoint, or null for nothing to highlight. */
export function visibleChange(kind: string, changedAt: Date | string | null | undefined, onlyRecent: boolean): Exclude<ChangeKind, "INITIAL"> | null {
  if (!(kind in CHANGE_META)) return null;
  // Deprecated / removed stay visible for good: clients must keep knowing about them.
  if (kind === "DEPRECATED" || kind === "REMOVED") return kind;
  return !onlyRecent || isRecent(changedAt) ? (kind as Exclude<ChangeKind, "INITIAL">) : null;
}

/** Escapes a change note and turns `x` into <code>, the only markup notes use. Safe for dangerouslySetInnerHTML. */
export function noteHtml(text: string): string {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return esc.replace(/`([^`]+)`/g, '<code class="rounded bg-muted px-1 font-mono text-[0.85em]">$1</code>');
}
