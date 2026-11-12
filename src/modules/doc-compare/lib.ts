/**
 * So sánh tài liệu — so sánh 2 phiên bản tài liệu ngay trên trình duyệt (file không gửi lên server,
 * phù hợp cả Vercel gói miễn phí vì không có xử lý nặng phía server).
 */
import { readDocx } from "./docx-reader";
import type { ParsedDocument } from "./model";
import type { ReadProgress } from "./pdf-reader";

export const ACCEPTED_TYPES = ".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
/** Giới hạn để trình duyệt không bị treo với file quá lớn. */
export const MAX_FILE_BYTES = 60 * 1024 * 1024;

export function documentFormat(file: File): "docx" | "pdf" | "doc" | null {
  const name = file.name.toLowerCase();
  if (name.endsWith(".docx") || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "docx";
  if (name.endsWith(".pdf") || file.type === "application/pdf") return "pdf";
  if (name.endsWith(".doc") || file.type === "application/msword") return "doc";
  return null;
}

/** Giới hạn đọc tài liệu (Super Admin chỉnh ở cài đặt tool So sánh tài liệu). */
export type ReadLimits = { maxBytes: number; maxPages: number };
export const DEFAULT_READ_LIMITS: ReadLimits = { maxBytes: MAX_FILE_BYTES, maxPages: 300 };

export async function readDocument(file: File, onProgress?: ReadProgress, limits: ReadLimits = DEFAULT_READ_LIMITS): Promise<ParsedDocument> {
  if (file.size > limits.maxBytes) throw new Error(`"${file.name}" lớn hơn ${Math.round(limits.maxBytes / 1024 / 1024)} MB.`);
  const format = documentFormat(file);
  if (format === "doc") throw new Error(`"${file.name}" là file Word 97-2003 (.doc). Hãy mở bằng Word và chọn Lưu thành .docx rồi thử lại.`);
  if (format === "docx") return readDocx(await file.arrayBuffer(), file.name);
  if (format === "pdf") {
    const { readPdf } = await import("./pdf-reader");
    return readPdf(file, onProgress, limits.maxPages);
  }
  throw new Error(`"${file.name}" không phải DOCX hoặc PDF.`);
}
