import "server-only";

import { NextResponse } from "next/server";
import { db } from "@/core/db";
import { AppError } from "@/core/errors";
import { logger } from "@/core/logger";
import { requireUser, toolRole } from "@/core/auth/session";
import type { Prisma } from "@/generated/prisma/client";
import { summaryOf } from "../services/catalog";
import { validateLesson } from "../services/validation";
import type { Lesson, LessonSummary } from "../types/lesson";

/** "file" của bài lưu trong database trong manifest (để client biết tải qua API thay vì file tĩnh). */
export const DB_FILE = "db";
export const audioUrl = (id: string) => `/api/listen-fill/audio/${id}`;

/** Người dùng có quyền vào Nghe & điền từ (mọi vai trò). */
export async function requirePlayer() {
  const user = await requireUser();
  const role = toolRole(user, "listen-fill");
  if (!role) throw new AppError("FORBIDDEN", "Bạn chưa được cấp quyền dùng Nghe & điền từ");
  return { user, role };
}

/** Chỉ vai trò Biên tập nội dung (Super Admin nhận vai trò này) được xuất bản / gỡ bài. */
export async function requireEditor() {
  const { user, role } = await requirePlayer();
  if (role !== "EDITOR") throw new AppError("FORBIDDEN", "Chỉ vai trò Biên tập nội dung được xuất bản bài nghe");
  return user;
}

export async function listDbLessons(): Promise<Lesson[]> {
  const rows = await db.listenLesson.findMany({ select: { data: true }, orderBy: { updatedAt: "desc" } });
  return rows.flatMap((r) => {
    const check = validateLesson(r.data);
    return check.ok ? [check.lesson] : [];
  });
}

export async function listDbSummaries(): Promise<LessonSummary[]> {
  return (await listDbLessons()).map((lesson) => summaryOf(lesson, DB_FILE));
}

export async function getDbLesson(id: string): Promise<Lesson | null> {
  const row = await db.listenLesson.findUnique({ where: { id }, select: { data: true } });
  if (!row) return null;
  const check = validateLesson(row.data);
  return check.ok ? check.lesson : null;
}

/** Định dạng audio nhận diện theo nội dung file (không tin MIME / đuôi file do trình duyệt gửi). */
export function sniffAudio(b: Buffer): string | null {
  if (b.length < 12) return null;
  if (b.subarray(0, 3).toString("latin1") === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return "audio/mpeg";
  if (b.subarray(0, 4).toString("latin1") === "OggS") return "audio/ogg";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WAVE") return "audio/wav";
  if (b.subarray(4, 8).toString("latin1") === "ftyp") return "audio/mp4";
  if (b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "audio/webm";
  return null;
}

/** Xoá file audio không còn bài nào dùng. */
export async function deleteOrphanAudio(ids: (string | null | undefined)[]) {
  const candidates = ids.filter((id): id is string => !!id);
  if (!candidates.length) return;
  await db.listenAudio.deleteMany({ where: { id: { in: candidates }, lessons: { none: {} } } });
}

/** Xuất bản (tạo / cập nhật) một bài; `audio` là file mới nếu có. Trả về bài đã lưu. */
export async function publishLesson(input: unknown, audio: { data: Buffer; mime: string } | null, userId: string): Promise<Lesson> {
  const check = validateLesson(input);
  if (!check.ok) throw new AppError("VALIDATION", `Bài chưa hợp lệ: ${check.issues[0]?.path} – ${check.issues[0]?.message}`);
  const lesson: Lesson = { ...check.lesson, status: "published", demo: undefined, updatedAt: new Date().toISOString() };

  const previous = await db.listenLesson.findUnique({ where: { id: lesson.id }, select: { audioId: true } });
  let audioId: string | null = null;
  if (audio) {
    const saved = await db.listenAudio.create({ data: { mime: audio.mime, size: audio.data.length, data: new Uint8Array(audio.data), uploadedById: userId }, select: { id: true } });
    audioId = saved.id;
    lesson.audio = { ...lesson.audio, src: audioUrl(audioId), mode: lesson.audio.mode === "tts" ? "auto" : lesson.audio.mode };
  } else if (lesson.audio.src?.startsWith("/api/listen-fill/audio/")) {
    // giữ file đã xuất bản trước đó
    audioId = lesson.audio.src.slice("/api/listen-fill/audio/".length);
    if (!(await db.listenAudio.findUnique({ where: { id: audioId }, select: { id: true } }))) throw new AppError("VALIDATION", "File audio của bài không còn trên máy chủ. Hãy gán lại MP3.");
  } else if (lesson.audio.src?.startsWith("idb:")) {
    throw new AppError("VALIDATION", "Thiếu file audio của bản nháp. Hãy gán lại MP3 rồi xuất bản.");
  }

  const row = { language: lesson.language, title: lesson.title, data: lesson as unknown as Prisma.InputJsonValue, audioId, publishedById: userId };
  await db.listenLesson.upsert({ where: { id: lesson.id }, create: { id: lesson.id, ...row }, update: row });
  if (previous?.audioId && previous.audioId !== audioId) await deleteOrphanAudio([previous.audioId]);
  return lesson;
}

export async function unpublishLesson(id: string) {
  const row = await db.listenLesson.findUnique({ where: { id }, select: { audioId: true } });
  if (!row) throw new AppError("NOT_FOUND", "Bài này không có trên website (bài mẫu đi kèm hệ thống không gỡ được ở đây)");
  await db.listenLesson.delete({ where: { id } });
  await deleteOrphanAudio([row.audioId]);
}

/** Chuyển lỗi thành JSON cho route handler. */
export function errorResponse(error: unknown, what: string) {
  if (error instanceof AppError) return NextResponse.json({ ok: false, message: error.message }, { status: error.status });
  logger.error(`listen-fill ${what} failed`, { error });
  return NextResponse.json({ ok: false, message: "Lỗi hệ thống" }, { status: 500 });
}
