/**
 * Quy trình "Google Sheet → AI soạn → người duyệt → đăng". n8n chỉ chuyển dữ liệu qua lại; mọi quy tắc nằm ở đây.
 * Tên cột phải khớp đúng với file mẫu public/templates/lich-dang-bai.xlsx.
 */
import "server-only";
import { z } from "zod";
import { db } from "@/core/db";
import { slugify } from "@/core/slug";
import { makeCoverBackground } from "./cover-ai";
import { moneyAmounts, seoIssues, unknownPrices, type Draft } from "./seo";
import { productFacts, siteUrl } from "./facts";

export const COL = {
  id: "ID",
  topic: "Chủ đề",
  keyword: "Từ khóa SEO",
  notes: "Yêu cầu thêm",
  status: "Trạng thái",
  date: "Ngày đăng",
  title: "Tiêu đề",
  description: "Mô tả SEO",
  content: "Nội dung",
  link: "Link bài",
  image: "Ảnh bìa",
  system: "Ghi chú hệ thống",
} as const;

export const STATUS = { waiting: "Chờ duyệt", approved: "Đã duyệt", rewrite: "Soạn lại", drop: "Bỏ", published: "Đã đăng", error: "Lỗi" } as const;

export type Row = Record<string, unknown> & { row_number?: number };
/** n8n ghi lại đúng các cột này (ánh xạ tự động theo tên, khớp dòng bằng row_number). */
export type RowResult = { action: "generate" | "update" | "skip"; row_number?: number; [column: string]: unknown };

const text = (row: Row, column: string) => String(row[column] ?? "").trim();
const now = () => new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false });

const update = (row: Row, values: Record<string, string>): RowResult => ({ action: "update", row_number: row.row_number, ...values });
const problem = (row: Row, message: string) => update(row, { [COL.status]: STATUS.error, [COL.system]: `${message} (${now()})` });

/** Ngày đăng "dd/mm/yyyy" (hoặc yyyy-mm-dd) lúc 8 giờ sáng giờ Việt Nam; trống = đăng ngay. */
export function publishTime(value: string, current = new Date()): Date | null {
  if (!value) return current;
  const vn = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const [y, m, d] = vn ? [+vn[3], +vn[2], +vn[1]] : iso ? [+iso[1], +iso[2], +iso[3]] : [0, 0, 0];
  if (!y) return null;
  const at = new Date(Date.UTC(y, m - 1, d, 1, 0, 0));
  if (at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return null;
  return at;
}

const SCHEMA = {
  type: "OBJECT",
  properties: { title: { type: "STRING" }, description: { type: "STRING" }, content: { type: "STRING" } },
  required: ["title", "description", "content"],
};

async function geminiRequest(row: Row, model: string) {
  const facts = await productFacts();
  const prompt = [
    "Bạn là người viết nội dung SEO tiếng Việt cho sản phẩm dưới đây. Viết MỘT bài cho trang Tin tức.",
    "",
    "QUY TẮC BẮT BUỘC:",
    "1. Chỉ dùng thông tin trong mục DỮ LIỆU và YÊU CẦU. Không bịa tính năng, giá, khuyến mãi, số liệu, lời khách hàng, giải thưởng.",
    "2. Mọi số tiền phải chép đúng như dữ liệu. Không làm tròn, không tự tính ra số mới.",
    "3. Không hứa kết quả chắc chắn, không dùng từ 'tốt nhất', 'số 1', 'duy nhất'.",
    "4. title: 40–60 ký tự, chứa từ khóa chính. description: 120–155 ký tự, chứa từ khóa chính.",
    "5. content: Markdown, 600–900 từ, KHÔNG có tiêu đề cấp 1 (#). Đoạn mở đầu chứa từ khóa chính. Có 3–5 mục '##', có thể có '###' và danh sách.",
    "6. Cuối bài có một mục kêu gọi hành động với liên kết Markdown tới trang phù hợp của sản phẩm.",
    "7. Không viết tắt chữ 'đ' đi kèm số (như '3đ' cho '3 điểm', '3 đợt'): viết đầy đủ bằng chữ. Chỉ nhắc số tiền khi chủ đề thật sự cần và phải đúng như DỮ LIỆU.",
    "",
    "DỮ LIỆU:",
    facts.text,
    "",
    "YÊU CẦU:",
    `Chủ đề: ${text(row, COL.topic)}`,
    `Từ khóa chính: ${text(row, COL.keyword) || "(tự chọn từ chủ đề)"}`,
    `Yêu cầu thêm: ${text(row, COL.notes) || "(không có)"}`,
  ].join("\n");
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    body: { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0.4 } },
  };
}

/** Bước 1: n8n gửi từng dòng của sheet, Hub trả lời việc cần làm. */
export async function planRow(row: Row, model: string): Promise<RowResult & { gemini?: { url: string; body: unknown } }> {
  const status = text(row, COL.status);
  if (!text(row, COL.topic) || !row.row_number) return { action: "skip" };
  if (status === "" || status === STATUS.rewrite) return { action: "generate", row_number: row.row_number, gemini: await geminiRequest(row, model) };
  if (status === STATUS.approved) return publishRow(row);
  return { action: "skip" };
}

async function uniqueSlug(title: string, exceptId?: string) {
  const base = slugify(title).slice(0, 80) || "bai-viet";
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const used = await db.post.findUnique({ where: { slug }, select: { id: true } });
    if (!used || used.id === exceptId) return slug;
  }
}

const allowedPrices = async (row: Row) => [...(await productFacts()).prices, ...moneyAmounts(`${text(row, COL.topic)} ${text(row, COL.notes)}`)];

function checks(draft: Draft, allowed: number[]) {
  const wrong = unknownPrices(draft, allowed);
  const prices = wrong.length ? [`Số tiền không khớp bảng giá: ${wrong.map((n) => `${n.toLocaleString("vi-VN")}đ`).join(", ")}`] : [];
  return { prices, all: [...prices, ...seoIssues(draft)] };
}

const draftSchema = z.object({ title: z.string().trim().min(5).max(200), description: z.string().trim().max(400), content: z.string().trim().min(200).max(60_000) });

/** Bước 2: nhận câu trả lời của Gemini, lưu bản nháp và trả nội dung để ghi vào sheet. */
export async function saveDraft(row: Row, response: unknown): Promise<RowResult> {
  if (!row.row_number) return { action: "skip" };
  const answer = (response as { candidates?: { content?: { parts?: { text?: string }[] } }[] })?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
  if (!answer) {
    const reason = (response as { error?: { message?: string } })?.error?.message ?? "không có nội dung trả về";
    return problem(row, `Gemini lỗi: ${String(reason).slice(0, 300)}`);
  }
  let parsed: z.infer<typeof draftSchema>;
  try {
    parsed = draftSchema.parse(JSON.parse(answer));
  } catch {
    return problem(row, "Gemini trả về nội dung sai định dạng hoặc quá ngắn. Đổi Trạng thái thành “Soạn lại” để thử lại");
  }
  const draft: Draft = { ...parsed, keyword: text(row, COL.keyword) };
  const result = checks(draft, await allowedPrices(row));
  const id = text(row, COL.id);
  const existing = id ? await db.post.findUnique({ where: { id } }) : null;
  // bài đã đăng không bị bản nháp ghi đè
  if (existing?.status === "PUBLISHED") return problem(row, "Bài này đã đăng. Sửa bài trong trang quản trị, hoặc xóa ô ID để viết bài mới");
  const data = { title: draft.title, description: draft.description, keyword: draft.keyword, content: draft.content, warnings: result.all };
  const post = existing
    ? await db.post.update({ where: { id: existing.id }, data })
    : await db.post.create({ data: { ...data, slug: await uniqueSlug(draft.title) } });
  const coverNote = await makeCoverBackground(post.id, post.title, draft.keyword);
  return update(row, {
    [COL.id]: post.id,
    [COL.status]: STATUS.waiting,
    [COL.title]: post.title,
    [COL.description]: post.description,
    [COL.content]: post.content,
    [COL.image]: `${siteUrl()}/api/blog-cover/${post.id}`,
    [COL.link]: `${siteUrl()}/admin/posts/${post.id}`,
    [COL.system]: `${result.all.length ? `Cần xem: ${result.all.join("; ")}` : "Đạt kiểm tra số liệu và SEO"}. ${coverNote}. Soạn lúc ${now()}`,
  });
}

/** Bước 3: dòng đã duyệt. Nội dung lấy từ sheet (người duyệt có thể đã sửa). Giá sai thì không đăng. */
export async function publishRow(row: Row): Promise<RowResult> {
  const post = await db.post.findUnique({ where: { id: text(row, COL.id) || "-" } });
  if (!post) return problem(row, "Không tìm thấy bản nháp. Xóa Trạng thái để soạn lại");
  const draft: Draft = { title: text(row, COL.title) || post.title, description: text(row, COL.description) || post.description, keyword: text(row, COL.keyword), content: text(row, COL.content) || post.content };
  const at = publishTime(text(row, COL.date));
  if (!at) return problem(row, "Ngày đăng phải có dạng dd/mm/yyyy");
  const result = checks(draft, await allowedPrices(row));
  if (result.prices.length) return problem(row, `Chưa đăng. ${result.prices.join("; ")}. Sửa nội dung rồi chọn “Đã duyệt” lại`);
  // đường dẫn giữ nguyên sau khi đã đăng để không mất thứ hạng tìm kiếm
  const slug = post.status === "PUBLISHED" ? post.slug : await uniqueSlug(draft.title, post.id);
  await db.post.update({ where: { id: post.id }, data: { ...draft, slug, warnings: result.all, status: "PUBLISHED", publishedAt: post.publishedAt ?? at } });
  const scheduled = (post.publishedAt ?? at) > new Date();
  return update(row, {
    [COL.status]: STATUS.published,
    [COL.link]: `${siteUrl()}/tin-tuc/${slug}`,
    [COL.system]: scheduled ? `Đã hẹn giờ, bài hiện lúc 8:00 ngày ${text(row, COL.date)}` : `Đã đăng lúc ${now()}`,
  });
}
