/**
 * Thư viện bài đã xuất bản: file tĩnh trong public/listen-fill-data (tải theo nhu cầu, có cache).
 * manifest.json chỉ chứa thông tin rút gọn; nội dung từng bài nằm trong lessons/<ngôn ngữ>.json.
 */
import { DATA_BASE, type Lesson, type LessonFile, type LessonSummary, type Manifest } from "../types/lesson";
import { validateLesson } from "./validation";

let manifestPromise: Promise<Manifest> | null = null;
const filePromises = new Map<string, Promise<Lesson[]>>();

export function fetchManifest(): Promise<Manifest> {
  manifestPromise ??= fetch(`${DATA_BASE}/manifest.json`, { cache: "no-cache" })
    .then(async (response) => {
      if (response.status === 404) return { schemaVersion: 1, generatedAt: "", lessons: [] } satisfies Manifest;
      if (!response.ok) throw new Error(`Không tải được danh sách bài học (HTTP ${response.status}).`);
      const manifest = (await response.json()) as Manifest;
      return { ...manifest, lessons: Array.isArray(manifest.lessons) ? manifest.lessons : [] };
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
      fetch(`${DATA_BASE}/${file}`, { cache: "no-cache" })
        .then(async (response) => {
          if (!response.ok) throw new Error(`Không tải được ${file} (HTTP ${response.status}).`);
          const data = (await response.json()) as LessonFile;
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
  const lessons = await fetchLessonFile(summary.file);
  return lessons.find((l) => l.id === id) ?? null;
}

/** Tải mọi bài đã xuất bản (Content Studio cần để xuất trọn thư viện). */
export async function fetchAllPublished(): Promise<Lesson[]> {
  const manifest = await fetchManifest();
  const files = [...new Set(manifest.lessons.map((l) => l.file))];
  return (await Promise.all(files.map(fetchLessonFile))).flat();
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
