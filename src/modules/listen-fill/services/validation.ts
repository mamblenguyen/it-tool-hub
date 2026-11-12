/**
 * Kiểm tra dữ liệu bài nghe (dùng khi import JSON, lưu nháp và trước khi xuất bản).
 * Báo lỗi theo đường dẫn trường, vd. "questions[2].acceptedAnswers".
 */
import { z } from "zod";
import { BLANK, LANGUAGE_CODES, LEVELS, QUESTION_TYPES, SCHEMA_VERSION, type Lesson } from "../types/lesson";

const id = z.string().trim().min(1, "Không được để trống").max(80, "Tối đa 80 ký tự").regex(/^[a-z0-9][a-z0-9-]*$/, "Chỉ dùng chữ thường không dấu, số và dấu gạch ngang");

const questionSchema = z
  .object({
    id,
    type: z.enum(QUESTION_TYPES),
    text: z.string().trim().min(1, "Thiếu nội dung được đọc"),
    sentence: z.string().optional(),
    answer: z.string().trim().min(1, "Thiếu đáp án"),
    acceptedAnswers: z.array(z.string().trim().min(1)).default([]),
    hint: z.string().optional(),
    explanation: z.string().optional(),
    translation: z.string().optional(),
    points: z.number().int().min(0).max(1000).default(10),
    caseSensitive: z.boolean().optional(),
    strictPunctuation: z.boolean().optional(),
    audioStart: z.number().min(0).optional(),
    audioEnd: z.number().min(0).optional(),
  })
  .superRefine((q, ctx) => {
    if (q.type === "missing-word" || q.type === "missing-phrase") {
      if (!q.sentence || !q.sentence.includes(BLANK)) ctx.addIssue({ code: "custom", path: ["sentence"], message: `Câu hỏi điền từ phải có chỗ trống "${BLANK}"` });
      else if (q.sentence.split(BLANK).length > 2) ctx.addIssue({ code: "custom", path: ["sentence"], message: "Mỗi câu hỏi chỉ có một chỗ trống" });
      else if (q.sentence.replace(BLANK, q.answer).replace(/\s+/g, " ").trim() !== q.text.replace(/\s+/g, " ").trim()) {
        ctx.addIssue({ code: "custom", path: ["sentence"], message: "Điền đáp án vào chỗ trống không khớp với câu được đọc" });
      }
    }
    if (q.audioStart !== undefined && q.audioEnd !== undefined && q.audioEnd <= q.audioStart) {
      ctx.addIssue({ code: "custom", path: ["audioEnd"], message: "Thời điểm kết thúc phải sau thời điểm bắt đầu" });
    }
  });

export const lessonSchema = z
  .object({
    schemaVersion: z.number().int().min(1).max(SCHEMA_VERSION, `Phiên bản schema mới hơn ứng dụng hỗ trợ (${SCHEMA_VERSION})`),
    id,
    title: z.string().trim().min(1, "Thiếu tên bài").max(200),
    description: z.string().default(""),
    language: z.enum(LANGUAGE_CODES as [string, ...string[]], { message: `Ngôn ngữ phải là một trong: ${LANGUAGE_CODES.join(", ")}` }),
    locale: z.string().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, "Locale dạng en-US, ja-JP…"),
    level: z.enum(LEVELS, { message: `Cấp độ phải là ${LEVELS.join(", ")}` }),
    category: z.string().trim().min(1, "Thiếu chủ đề"),
    tags: z.array(z.string().trim().min(1)).default([]),
    status: z.enum(["draft", "published"]),
    duration: z.number().min(0).optional(),
    transcript: z.string().trim().min(1, "Thiếu transcript"),
    translation: z.string().optional(),
    vocabulary: z.array(z.object({ term: z.string().trim().min(1), reading: z.string().optional(), meaning: z.string().trim().min(1), note: z.string().optional() })).default([]),
    audio: z
      .object({
        mode: z.enum(["mp3", "tts", "auto"]),
        src: z
          .string()
          .trim()
          .refine((v) => v === "" || v.startsWith("/") || v.startsWith("idb:"), "Đường dẫn audio phải bắt đầu bằng / (tính từ gốc website), không dùng đường dẫn trên máy tính")
          .optional(),
        ttsEnabled: z.boolean().default(true),
        ttsRate: z.number().min(0.5).max(2).optional(),
        ttsPitch: z.number().min(0).max(2).optional(),
        ttsVoice: z.string().optional(),
      })
      .superRefine((audio, ctx) => {
        if (audio.mode === "mp3" && !audio.src) ctx.addIssue({ code: "custom", path: ["src"], message: "Chế độ MP3 cần file audio" });
        if (audio.mode === "tts" && !audio.ttsEnabled) ctx.addIssue({ code: "custom", path: ["ttsEnabled"], message: "Chế độ TTS phải bật giọng đọc trình duyệt" });
      }),
    questions: z.array(questionSchema).min(1, "Bài học cần ít nhất 1 câu hỏi"),
    featured: z.boolean().optional(),
    demo: z.boolean().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .superRefine((lesson, ctx) => {
    const seen = new Set<string>();
    lesson.questions.forEach((q, i) => {
      if (seen.has(q.id)) ctx.addIssue({ code: "custom", path: ["questions", i, "id"], message: `Trùng ID câu hỏi "${q.id}"` });
      seen.add(q.id);
    });
    const locale = lesson.locale.toLowerCase();
    if (!locale.startsWith(lesson.language)) ctx.addIssue({ code: "custom", path: ["locale"], message: `Locale "${lesson.locale}" không khớp ngôn ngữ "${lesson.language}"` });
  });

export type ValidationIssue = { path: string; message: string };
export type ValidationResult = { ok: true; lesson: Lesson; issues: [] } | { ok: false; lesson: null; issues: ValidationIssue[] };

function formatPath(path: PropertyKey[]): string {
  return path.reduce<string>((out, part) => (typeof part === "number" ? `${out}[${part}]` : out ? `${out}.${String(part)}` : String(part)), "") || "(gốc)";
}

export function validateLesson(input: unknown): ValidationResult {
  const parsed = lessonSchema.safeParse(input);
  if (parsed.success) {
    const lesson = parsed.data as Lesson;
    // Đáp án chính luôn nằm trong danh sách đáp án chấp nhận.
    lesson.questions = lesson.questions.map((q) => ({ ...q, acceptedAnswers: [...new Set([q.answer, ...q.acceptedAnswers])] }));
    return { ok: true, lesson, issues: [] };
  }
  return { ok: false, lesson: null, issues: parsed.error.issues.map((issue) => ({ path: formatPath(issue.path), message: issue.message })) };
}

/** Đọc nội dung file JSON import: một bài, mảng bài, hoặc { lessons: [...] }. */
export function extractLessons(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  if (json && typeof json === "object" && Array.isArray((json as { lessons?: unknown }).lessons)) return (json as { lessons: unknown[] }).lessons;
  if (json && typeof json === "object") return [json];
  return [];
}

/** Lỗi cú pháp JSON kèm số dòng / cột (nếu trình duyệt cho biết vị trí). */
export function parseJsonWithPosition(text: string): { ok: true; value: unknown } | { ok: false; message: string } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const position = Number(message.match(/position (\d+)/)?.[1] ?? NaN);
    if (Number.isFinite(position)) {
      const before = text.slice(0, position);
      const line = before.split("\n").length;
      const column = position - before.lastIndexOf("\n");
      return { ok: false, message: `JSON sai cú pháp ở dòng ${line}, cột ${column}: ${message}` };
    }
    const lineCol = message.match(/line (\d+) column (\d+)/);
    return { ok: false, message: lineCol ? `JSON sai cú pháp ở dòng ${lineCol[1]}, cột ${lineCol[2]}: ${message}` : `JSON sai cú pháp: ${message}` };
  }
}
