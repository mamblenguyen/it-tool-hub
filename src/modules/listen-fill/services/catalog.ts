/**
 * Thư viện bài đã xuất bản, gồm 2 nguồn (tải theo nhu cầu, có cache):
 *  - bài mẫu đi kèm hệ thống: file tĩnh public/listen-fill-data (manifest.json + lessons/<ngôn ngữ>.json);
 *  - bài biên tập viên xuất bản từ Content Studio: database, qua /api/listen-fill/lessons (file = "db").
 * Bài trong database cùng id với bài mẫu được ưu tiên (biên tập viên có thể sửa bài mẫu rồi xuất bản).
 */
import { DATA_BASE, type Lesson, type LessonFile, type LessonSummary, type Manifest } from "../types/lesson";
import { validateLesson } from "./validation";

let manifestPromise: Promise<Manifest> | null = null;
const filePromises = new Map<string, Promise<Lesson[]>>();

const DB_FILE = "db";
const DB_API = "/api/listen-fill/lessons";

/** Xoá cache sau khi xuất bản / gỡ bài, để lần tải sau lấy dữ liệu mới. */
export function invalidateCatalog() {
  manifestPromise = null;
  filePromises.clear();
}

async function fetchStaticManifest(): Promise<Manifest> {
  const response = await fetch(`${DATA_BASE}/manifest.json`, { cache: "no-cache" });
  if (response.status === 404) return { schemaVersion: 1, generatedAt: "", lessons: [] };
  if (!response.ok) throw new Error(`Không tải được danh sách bài học (HTTP ${response.status}).`);
  const manifest = (await response.json()) as Manifest;
  return { ...manifest, lessons: Array.isArray(manifest.lessons) ? manifest.lessons : [] };
}

async function fetchDbSummaries(): Promise<LessonSummary[]> {
  const response = await fetch(DB_API, { cache: "no-store" });
  if (!response.ok) throw new Error(`Không tải được bài đã xuất bản (HTTP ${response.status}).`);
  const data = (await response.json()) as { lessons?: LessonSummary[] };
  return Array.isArray(data.lessons) ? data.lessons : [];
}

export function fetchManifest(): Promise<Manifest> {
  manifestPromise ??= Promise.all([fetchStaticManifest(), fetchDbSummaries()])
    .then(([manifest, dbLessons]) => {
      const fromDb = new Set(dbLessons.map((l) => l.id));
      return { ...manifest, lessons: [...dbLessons, ...manifest.lessons.filter((l) => !fromDb.has(l.id))] };
    })
    .catch((error: unknown) => {
      manifestPromise = null;
      throw error instanceof Error ? error : new Error("Không tải được danh sách bài học.");
    });
  return manifestPromise;
}

function fetchLessonFile(file: string): Promise<Lesson[]> {
  if (!filePromises.has(file)) {
    filePromises.set(
      file,
      fetch(file === DB_FILE ? `${DB_API}?full=1` : `${DATA_BASE}/${file}`, { cache: "no-cache" })
        .then(async (response) => {
          if (!response.ok) throw new Error(`Không tải được ${file === DB_FILE ? "bài đã xuất bản" : file} (HTTP ${response.status}).`);
          const data = (await response.json()) as Pick<LessonFile, "lessons">;
          // Chỉ nhận bài hợp lệ: file hỏng một bài không làm hỏng cả thư viện.
          return (data.lessons ?? []).flatMap((raw) => {
            const result = validateLesson(raw);
            return result.ok ? [result.lesson] : [];
          });
        })
        .catch((error: unknown) => {
          filePromises.delete(file);
          throw error;
        }),
    );
  }
  return filePromises.get(file)!;
}

export async function fetchPublishedLesson(id: string): Promise<Lesson | null> {
  const manifest = await fetchManifest();
  const summary = manifest.lessons.find((l) => l.id === id);
  if (!summary) return null;
  if (summary.file === DB_FILE) {
    const response = await fetch(`${DB_API}/${encodeURIComponent(id)}`, { cache: "no-store" });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Không tải được bài (HTTP ${response.status}).`);
    const result = validateLesson(((await response.json()) as { lesson?: unknown }).lesson);
    return result.ok ? result.lesson : null;
  }
  const lessons = await fetchLessonFile(summary.file);
  return lessons.find((l) => l.id === id) ?? null;
}

/** Tải mọi bài đã xuất bản (Content Studio cần để sửa / xuất trọn thư viện). Bài trong database được ưu tiên. */
export async function fetchAllPublished(): Promise<Lesson[]> {
  const manifest = await fetchManifest();
  const files = [...new Set(manifest.lessons.map((l) => l.file))];
  const byFile = await Promise.all(files.map(async (file) => ({ file, lessons: await fetchLessonFile(file) })));
  const wanted = new Map(manifest.lessons.map((l) => [l.id, l.file]));
  return byFile.flatMap(({ file, lessons }) => lessons.filter((l) => wanted.get(l.id) === file));
}

/** Id các bài đang lưu trong database (xuất bản từ Content Studio), tức là gỡ được khỏi website. */
export async function publishedInDatabase(): Promise<Set<string>> {
  const manifest = await fetchManifest();
  return new Set(manifest.lessons.filter((l) => l.file === DB_FILE).map((l) => l.id));
}

export function summaryOf(lesson: Lesson, file: string): LessonSummary {
  return {
    id: lesson.id,
    title: lesson.title,
    description: lesson.description,
    language: lesson.language,
    level: lesson.level,
    category: lesson.category,
    tags: lesson.tags,
    duration: lesson.duration,
    featured: lesson.featured,
    demo: lesson.demo,
    updatedAt: lesson.updatedAt,
    questionCount: lesson.questions.length,
    hasMp3: !!lesson.audio.src && lesson.audio.mode !== "tts",
    file,
  };
}

/** Thời lượng ước tính khi đọc bằng TTS (giây). */
export function estimateDuration(text: string, language: Lesson["language"]): number {
  const perSecond = language === "zh" ? 4.5 : language === "ja" ? 7 : language === "ko" ? 7 : 14;
  return Math.max(1, Math.round(text.length / perSecond));
}
