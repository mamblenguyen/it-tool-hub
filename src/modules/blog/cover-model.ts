/** Phần thuần của ảnh bìa: lời nhắc tạo ảnh, đọc kết quả Gemini, chọn ảnh chụp màn hình Hub. Không đụng mạng hay database. */
import { fold } from "./seo";

export const DEFAULT_IMAGE_MODEL = "gemini-3.1-flash-lite-image";

/** Ảnh nền chỉ là hình minh họa: cấm chữ để không bao giờ có lỗi chính tả hay giao diện giả. */
export function imagePrompt(title: string, keyword: string): string {
  return [
    "Realistic, high-quality editorial photograph for a Vietnamese tech/lifestyle blog cover, 16:9.",
    `Subject: ${title}${keyword ? ` (keyword: ${keyword})` : ""}.`,
    "Natural, believable everyday scene in Vietnam, soft natural light, shallow depth of field, calm teal and warm neutral tones.",
    "Leave the right third of the frame uncluttered. Absolutely no text, letters, numbers, logos, watermarks or readable screens. No distorted hands or faces.",
  ].join(" ");
}

type Json = Record<string, unknown>;
const asArray = (v: unknown): Json[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Json[]) : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Lấy ảnh base64 từ câu trả lời, chịu được cả hai kiểu của Google (Interactions: steps[].content[], generateContent: candidates[].content.parts[]). */
export function extractImage(response: unknown): { data: string; mime: string } | null {
  const r = (response ?? {}) as Json;
  for (const step of asArray(r.steps)) {
    for (const c of asArray(step.content)) {
      if (str(c.type) === "image" && str(c.data)) return { data: str(c.data), mime: str(c.mime_type) || "image/jpeg" };
    }
  }
  for (const cand of asArray(r.candidates)) {
    for (const p of asArray((cand.content as Json | undefined)?.parts)) {
      const inline = (p.inlineData ?? p.inline_data) as Json | undefined;
      if (inline && str(inline.data)) return { data: str(inline.data), mime: str(inline.mimeType) || str(inline.mime_type) || "image/jpeg" };
    }
  }
  return null;
}

export function apiError(response: unknown): string {
  const e = ((response ?? {}) as Json).error as Json | string | undefined;
  return (typeof e === "string" ? e : str((e as Json | undefined)?.message)).slice(0, 200);
}

/** Ảnh chụp màn hình thật của Hub (public/blog-shots/<tên>.jpg), chọn theo chủ đề bài. */
export const SHOTS: { name: string; words: string[] }[] = [
  { name: "qr-pay", words: ["qr", "nhan tien", "chuyen khoan", "vietqr"] },
  { name: "split-bill", words: ["chia tien", "chia hoa don", "an chung", "chia bill"] },
  { name: "expense", words: ["chi tieu", "so quy", "thu chi", "ngan sach"] },
  { name: "scan-pdf", words: ["scan", "quet", "pdf", "tai lieu"] },
  { name: "calculators", words: ["may tinh", "lai suat", "vay", "bmi", "tinh toan"] },
  { name: "reminders", words: ["nhac", "gio", "lich", "ngay", "hen", "nho"] },
];
export const DEFAULT_SHOT = "today";

export function pickShot(title: string, keyword: string): string {
  const text = fold(`${keyword} ${title}`);
  return SHOTS.find((s) => s.words.some((w) => text.includes(w)))?.name ?? DEFAULT_SHOT;
}
