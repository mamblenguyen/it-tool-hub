/** Quy tắc thuần của "thư mỗi ngày": chọn thư theo ngày, đọc danh sách thư dán vào để nhập hàng loạt. Không đụng database. */

export type LetterDraft = { title: string; body: string; author: string };

export const MAX_LETTERS = 1500;
export const MAX_BODY = 5000;
export const MIN_BODY = 20;

const DAY = 86_400_000;

/** Số ngày kể từ 1/1/1970 của một ngày (Date đã là 0h UTC, ví dụ từ todayVN()). */
export const dayNumber = (day: Date) => Math.floor(day.getTime() / DAY);

/**
 * Thư của một ngày: lần lượt từng thư theo số thứ tự, hết vòng thì quay lại thư đầu.
 * Cùng một ngày thì mọi người thấy cùng một thư. Trả -1 khi chưa có thư nào.
 */
export function letterIndexFor(day: Date, count: number): number {
  if (count <= 0) return -1;
  return ((dayNumber(day) % count) + count) % count;
}

/**
 * Đọc danh sách thư dán vào ô nhập. Các thư cách nhau bằng một dòng chỉ có `---`.
 * Trong mỗi thư: dòng đầu dạng `# Tiêu đề` (không bắt buộc), dòng cuối dạng `— Tên người viết` (không bắt buộc).
 * Thư quá ngắn hoặc quá dài bị bỏ qua và được báo lại.
 */
export function parseLetters(text: string): { letters: LetterDraft[]; skipped: { index: number; reason: string }[] } {
  const letters: LetterDraft[] = [];
  const skipped: { index: number; reason: string }[] = [];
  const blocks = text.replace(/\r\n?/g, "\n").split(/^[ \t]*---[ \t]*$/m);
  blocks.forEach((block, i) => {
    let lines = block.trim().split("\n");
    if (lines.length === 1 && !lines[0].trim()) return;
    let title = "";
    let author = "";
    const head = /^#\s+(.+)$/.exec(lines[0].trim());
    if (head) {
      title = head[1].trim().slice(0, 200);
      lines = lines.slice(1);
    }
    const last = lines.length ? /^(?:—|--|–)\s*(.+)$/.exec(lines[lines.length - 1].trim()) : null;
    if (last) {
      author = last[1].trim().slice(0, 120);
      lines = lines.slice(0, -1);
    }
    const body = lines.join("\n").trim();
    if (body.length < MIN_BODY) return void skipped.push({ index: i + 1, reason: `quá ngắn (dưới ${MIN_BODY} ký tự)` });
    if (body.length > MAX_BODY) return void skipped.push({ index: i + 1, reason: `quá dài (trên ${MAX_BODY} ký tự)` });
    letters.push({ title, body, author });
  });
  return { letters, skipped };
}

/** Đoạn mở đầu để làm mô tả trang (cắt ở ranh giới từ). */
export function excerpt(body: string, max = 150): string {
  const flat = body.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20))}…`;
}
