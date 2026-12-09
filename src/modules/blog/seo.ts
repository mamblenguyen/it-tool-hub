/** Kiểm tra SEO và độ chính xác số liệu của bài viết. Thuần, không đụng database. */

export type Draft = { title: string; description: string; keyword: string; content: string };

export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

const UNIT: Record<string, number> = { "": 1, d: 1, dong: 1, vnd: 1, k: 1_000, nghin: 1_000, ngan: 1_000, tr: 1_000_000, trieu: 1_000_000, ty: 1_000_000_000 };

/**
 * Các số tiền viết trong văn bản, quy về đồng: "49.000đ", "49.000 ₫", "49k", "49 nghìn", "1,99 triệu".
 * Số không kèm đơn vị tiền (năm, số người, số ngày) bị bỏ qua.
 */
export function moneyAmounts(text: string): number[] {
  const plain = fold(text.replace(/₫/g, " dong "));
  const out: number[] = [];
  const re = /(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(dong|vnd|nghin|ngan|trieu|ty|tr|k|d)(?![a-z0-9])/g;
  for (const [, raw, unit] of plain.matchAll(re)) {
    // "49.000" / "1,990,000" là phân cách hàng nghìn; "1,99" / "1.5" là phần thập phân
    const grouped = /^\d{1,3}(?:[.,]\d{3})+$/.test(raw);
    const value = Number(grouped ? raw.replace(/[.,]/g, "") : raw.replace(",", "."));
    // "3đ", "5 d" đứng một mình: viết tắt (điểm, đợt...) chứ không phải giá; không có giá thật nào dưới 1.000đ
    if (unit === "d" && !grouped && value < 1000) continue;
    out.push(Math.round(value * UNIT[unit]));
  }
  return out;
}

/**
 * Số tiền trong bài mà không có trong bảng giá thật, cũng không có trong chủ đề / yêu cầu người viết đưa ra.
 * Số 0 ("0đ") được coi là "miễn phí".
 */
export function unknownPrices(draft: Pick<Draft, "title" | "description" | "content">, allowed: number[]): number[] {
  const ok = new Set([0, ...allowed]);
  return [...new Set(moneyAmounts(`${draft.title}\n${draft.description}\n${draft.content}`))].filter((n) => !ok.has(n));
}

export const wordCount = (markdown: string) => markdown.replace(/[#>*_`|\-()[\]]/g, " ").split(/\s+/).filter(Boolean).length;

/** Những điểm SEO chưa đạt, viết cho người duyệt bài đọc. */
export function seoIssues(d: Draft): string[] {
  const issues: string[] = [];
  const title = d.title.trim();
  const description = d.description.trim();
  const keyword = fold(d.keyword.trim());
  if (title.length < 30 || title.length > 65) issues.push(`Tiêu đề nên dài 30–65 ký tự (đang ${title.length})`);
  if (description.length < 110 || description.length > 165) issues.push(`Mô tả nên dài 110–165 ký tự (đang ${description.length})`);
  if (keyword) {
    if (!fold(title).includes(keyword)) issues.push("Từ khóa chưa có trong tiêu đề");
    if (!fold(description).includes(keyword)) issues.push("Từ khóa chưa có trong mô tả");
    if (!fold(d.content.split(/\s+/).slice(0, 120).join(" ")).includes(keyword)) issues.push("Từ khóa chưa xuất hiện ở đoạn mở đầu");
  }
  if (/^#\s/m.test(d.content)) issues.push("Nội dung không được có tiêu đề cấp 1 (#): trang đã có sẵn");
  if ((d.content.match(/^##\s/gm) ?? []).length < 2) issues.push("Nên có ít nhất 2 mục con (##)");
  const words = wordCount(d.content);
  if (words < 500) issues.push(`Bài ngắn (${words} từ), nên từ 600 từ`);
  return issues;
}
