/**
 * Import / Export của Content Studio.
 * - Import JSON: kiểm tra từng bài, báo trùng ID, cho xem trước; dữ liệu lỗi không được nhập.
 * - Import MP3: ghép file với bài theo tên file.
 * - Export: JSON (một/nhiều/toàn bộ bài) và gói ZIP đúng cấu trúc public/listen-fill-data để xuất bản.
 */
import { DATA_BASE, LANGUAGES, SCHEMA_VERSION, type LanguageCode, type Lesson, type LessonFile, type Manifest } from "../types/lesson";
import { summaryOf } from "./catalog";
import { extractLessons, parseJsonWithPosition, validateLesson, type ValidationIssue } from "./validation";

/* ---------------------------------- Import JSON ---------------------------------- */

export type ImportItem = {
  index: number;
  id: string | null;
  title: string | null;
  lesson: Lesson | null;
  issues: ValidationIssue[];
  /** ID đã có trong thư viện (bản nháp hoặc đã xuất bản) */
  duplicate: boolean;
  /** ID trùng với một bài khác trong chính file import */
  duplicateInFile: boolean;
};

export type ImportPlan = { error: string | null; items: ImportItem[] };

export function planImport(text: string, existingIds: Set<string>): ImportPlan {
  const parsed = parseJsonWithPosition(text);
  if (!parsed.ok) return { error: parsed.message, items: [] };
  const raw = extractLessons(parsed.value);
  if (raw.length === 0) return { error: "File không chứa bài học nào (cần một bài, một mảng bài, hoặc { \"lessons\": [...] }).", items: [] };

  const counts = new Map<string, number>();
  for (const item of raw) {
    const id = item && typeof item === "object" ? String((item as { id?: unknown }).id ?? "") : "";
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return {
    error: null,
    items: raw.map((item, index) => {
      const obj = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
      // Bài thiếu schemaVersion (file cũ / tự viết tay) được coi là phiên bản 1.
      const result = validateLesson({ schemaVersion: SCHEMA_VERSION, ...obj });
      const id = typeof obj.id === "string" ? obj.id : null;
      return {
        index,
        id,
        title: typeof obj.title === "string" ? obj.title : null,
        lesson: result.ok ? result.lesson : null,
        issues: result.issues,
        duplicate: !!id && existingIds.has(id),
        duplicateInFile: !!id && (counts.get(id) ?? 0) > 1,
      };
    }),
  };
}

/** Bài sẽ được nhập theo lựa chọn ghi đè / bỏ qua bài trùng ID. Bài lỗi và bài trùng trong file luôn bị bỏ. */
export function importable(plan: ImportPlan, overwrite: boolean): Lesson[] {
  const taken = new Set<string>();
  return plan.items.flatMap((item) => {
    if (!item.lesson || item.duplicateInFile || taken.has(item.lesson.id)) return [];
    if (item.duplicate && !overwrite) return [];
    taken.add(item.lesson.id);
    return [{ ...item.lesson, status: "draft" as const }];
  });
}

/* ---------------------------------- Import MP3 ---------------------------------- */

export type AudioMatch = { fileName: string; lessonId: string | null; reason: string };

const baseName = (name: string) => name.replace(/\.[^.]+$/, "").toLowerCase();

/**
 * Ghép file audio với bài: tên file = ID bài (hotel-001.mp3), bắt đầu bằng ID (hotel-001-v2.mp3),
 * hoặc trùng tên file trong đường dẫn audio đã khai báo.
 */
export function matchAudioFiles(fileNames: string[], lessons: Lesson[]): { matches: AudioMatch[]; duplicates: string[]; lessonsWithoutAudio: string[] } {
  const seen = new Map<string, number>();
  for (const name of fileNames) seen.set(name.toLowerCase(), (seen.get(name.toLowerCase()) ?? 0) + 1);
  const ids = [...lessons].map((l) => l.id).sort((a, b) => b.length - a.length);
  const matches = fileNames.map((fileName) => {
    const stem = baseName(fileName);
    const exact = lessons.find((l) => l.id === stem);
    if (exact) return { fileName, lessonId: exact.id, reason: "Tên file trùng ID bài" };
    const bySrc = lessons.find((l) => l.audio.src && baseName(l.audio.src.split("/").pop() ?? "") === stem);
    if (bySrc) return { fileName, lessonId: bySrc.id, reason: "Trùng tên file trong đường dẫn audio của bài" };
    const prefix = ids.find((id) => stem.startsWith(`${id}-`) || stem.startsWith(`${id}_`));
    if (prefix) return { fileName, lessonId: prefix, reason: "Tên file bắt đầu bằng ID bài" };
    return { fileName, lessonId: null, reason: "Chưa ghép được — chọn bài thủ công" };
  });
  const assigned = new Set(matches.map((m) => m.lessonId).filter(Boolean));
  return {
    matches,
    duplicates: [...seen.entries()].filter(([, n]) => n > 1).map(([name]) => name),
    lessonsWithoutAudio: lessons.filter((l) => l.audio.mode !== "tts" && !l.audio.src && !assigned.has(l.id)).map((l) => l.id),
  };
}

/* ---------------------------------- Export ---------------------------------- */

export type AudioBlob = { name: string; type: string; blob: Blob };
export type ExportFile = { path: string; content: string | Blob };

const extOf = (name: string, type: string) => (/\.wav$/i.test(name) || /wav/.test(type) ? "wav" : "mp3");

export function downloadJson(lessons: Lesson[], name: string) {
  const blob = new Blob([`${JSON.stringify({ schemaVersion: SCHEMA_VERSION, lessons }, null, 2)}\n`], { type: "application/json" });
  triggerDownload(blob, name);
}

export function triggerDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Dựng gói xuất bản: lessons/<ngôn ngữ>.json, audio/<ngôn ngữ>/<file>, manifest.json, README.txt.
 * Audio trong bản nháp ("idb:<key>") được đổi sang đường dẫn công khai /listen-fill-data/audio/...
 */
export function buildPackage(lessons: Lesson[], audio: Map<string, AudioBlob>, options: { onlyPublished: boolean; generatedAt?: string }) {
  const warnings: string[] = [];
  const files: ExportFile[] = [];
  const byLanguage = new Map<LanguageCode, Lesson[]>();
  let audioBytes = 0;

  for (const original of lessons) {
    if (options.onlyPublished && original.status !== "published") continue;
    const lesson: Lesson = structuredClone(original);
    const folder = LANGUAGES[lesson.language].folder;
    if (lesson.audio.src?.startsWith("idb:")) {
      const stored = audio.get(lesson.audio.src.slice(4));
      if (stored) {
        const fileName = `${lesson.id}.${extOf(stored.name, stored.type)}`;
        files.push({ path: `audio/${folder}/${fileName}`, content: stored.blob });
        audioBytes += stored.blob.size;
        lesson.audio.src = `${DATA_BASE}/audio/${folder}/${fileName}`;
      } else {
        warnings.push(`Bài "${lesson.id}": không tìm thấy file audio trong bản nháp — đã bỏ đường dẫn audio, bài sẽ dùng giọng đọc trình duyệt.`);
        lesson.audio.src = undefined;
        if (lesson.audio.mode === "mp3") lesson.audio = { ...lesson.audio, mode: "auto", ttsEnabled: true };
      }
    }
    lesson.status = "published";
    byLanguage.set(lesson.language, [...(byLanguage.get(lesson.language) ?? []), lesson]);
  }

  const summaries: Manifest["lessons"] = [];
  for (const [language, list] of [...byLanguage.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const file = `lessons/${LANGUAGES[language].folder}.json`;
    const sorted = [...list].sort((a, b) => a.id.localeCompare(b.id));
    const data: LessonFile = { schemaVersion: SCHEMA_VERSION, language, lessons: sorted };
    files.push({ path: file, content: `${JSON.stringify(data, null, 2)}\n` });
    summaries.push(...sorted.map((l) => summaryOf(l, file)));
  }
  const manifest: Manifest = { schemaVersion: SCHEMA_VERSION, generatedAt: options.generatedAt ?? new Date().toISOString(), lessons: summaries };
  files.push({ path: "manifest.json", content: `${JSON.stringify(manifest, null, 2)}\n` });
  files.push({ path: "README.txt", content: README(manifest) });
  return { files, manifest, warnings, audioBytes };
}

const README = (manifest: Manifest) => `Nghe & điền từ — gói nội dung
Tạo lúc: ${manifest.generatedAt}
Số bài: ${manifest.lessons.length}

CÁCH XUẤT BẢN
1. Giải nén toàn bộ gói này vào thư mục public/listen-fill-data/ của dự án IT Tool Hub
   (ghi đè manifest.json và các file lessons/*.json; file audio cũ không có trong gói vẫn được giữ).
2. Kiểm tra: mỗi đường dẫn "audio.src" trong lessons/*.json phải trỏ tới một file có thật trong public/listen-fill-data/audio/.
3. Chạy thử: npm run dev, mở /listen-fill và nghe thử vài bài.
4. Commit lên GitHub (git add public/listen-fill-data && git commit) rồi để Vercel deploy lại.

Lưu ý: gói này chứa TOÀN BỘ thư viện tại thời điểm xuất. Đừng giải nén một gói cũ đè lên gói mới hơn.
`;

/** Tạo file ZIP (thư viện chỉ được tải khi người dùng bấm xuất). */
export async function createZip(files: ExportFile[]): Promise<Blob> {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  for (const file of files) zip.file(file.path, file.content);
  return zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
}

/** Gộp bài đã xuất bản với bản nháp (bản nháp cùng ID ghi đè). */
export function mergeLibrary(published: Lesson[], drafts: Lesson[]): Lesson[] {
  const map = new Map(published.map((l) => [l.id, l]));
  for (const d of drafts) map.set(d.id, d);
  return [...map.values()];
}
