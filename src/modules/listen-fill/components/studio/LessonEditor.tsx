"use client";

/** Form soạn một bài nghe: thông tin, transcript, từ vựng, âm thanh, câu hỏi; kiểm tra dữ liệu trực tiếp. */
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Plus, Save, Trash2, X } from "lucide-react";
import { estimateDuration } from "../../services/catalog";
import { validateLesson } from "../../services/validation";
import { CATEGORIES, LANGUAGES, LANGUAGE_CODES, LEVELS, type LanguageCode, type Lesson } from "../../types/lesson";
import { AudioField } from "./AudioField";
import { QuestionsEditor } from "./QuestionsEditor";

type Props = {
  initial: Lesson;
  isNew: boolean;
  takenIds: Set<string>;
  onSave: (lesson: Lesson) => Promise<void>;
  onClose: () => void;
  onPreview: (lesson: Lesson) => void;
  onAudioStored: () => void;
  /** Dung lượng MP3 tối đa (cài đặt LISTEN_FILL_MAX_AUDIO_MB) */
  maxAudioMb?: number;
};

export function LessonEditor({ initial, isNew, takenIds, onSave, onClose, onPreview, onAudioStored, maxAudioMb = 4 }: Props) {
  const [lesson, setLesson] = useState<Lesson>(initial);
  const [dirty, setDirty] = useState(isNew);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const validation = useMemo(() => validateLesson(lesson), [lesson]);
  const idTaken = isNew && takenIds.has(lesson.id);
  const issues = validation.issues;

  const set = (patch: Partial<Lesson>) => {
    setLesson((current) => ({ ...current, ...patch }));
    setDirty(true);
    setMessage(null);
  };

  const save = async (status?: Lesson["status"]) => {
    const next: Lesson = { ...lesson, status: status ?? lesson.status, duration: lesson.duration ?? estimateDuration(lesson.transcript, lesson.language) };
    if (idTaken) return setMessage({ tone: "error", text: `ID "${lesson.id}" đã có trong thư viện. Hãy đặt ID khác.` });
    if (!next.id) return setMessage({ tone: "error", text: "Cần nhập ID bài học trước khi lưu." });
    if (next.status === "published" && !validateLesson(next).ok) return setMessage({ tone: "error", text: "Bài còn lỗi dữ liệu nên chưa thể đánh dấu Xuất bản. Bạn vẫn có thể lưu ở trạng thái Nháp." });
    setSaving(true);
    try {
      await onSave(next);
      setLesson(next);
      setDirty(false);
      setMessage({ tone: "ok", text: `Đã lưu bản nháp trong trình duyệt lúc ${new Date().toLocaleTimeString("vi-VN")}. Muốn đưa lên website, hãy Xuất gói ZIP và làm theo hướng dẫn xuất bản.` });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Không lưu được bản nháp." });
    } finally {
      setSaving(false);
    }
  };

  // Ctrl/⌘ + S để lưu; cảnh báo khi rời trang mà chưa lưu.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        document.getElementById("lf-save")?.click();
      }
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [dirty]);

  const field = "w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-violet-500";
  const label = "grid gap-1 text-sm font-medium";
  const section = "rounded-2xl border bg-card p-4 shadow-xs";
  const topIssues = issues.filter((i) => !i.path.startsWith("questions["));

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-2xl border bg-card/95 p-3 shadow-sm backdrop-blur">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{lesson.title || "Bài mới"}</p>
          <p className="text-xs text-muted-foreground">
            {isNew ? "Bài mới" : `ID: ${lesson.id}`} · {dirty ? "Có thay đổi chưa lưu" : "Đã lưu"} ·{" "}
            {validation.ok ? <span className="text-emerald-600">Dữ liệu hợp lệ</span> : <span className="text-red-600">{issues.length} lỗi dữ liệu</span>}
          </p>
        </div>
        <select value={lesson.status} onChange={(e) => set({ status: e.target.value as Lesson["status"] })} className="rounded-lg border bg-background px-2 py-1.5 text-sm" aria-label="Trạng thái">
          <option value="draft">Nháp (Draft)</option>
          <option value="published">Xuất bản (Published)</option>
        </select>
        <button type="button" onClick={() => onPreview(lesson)} disabled={dirty || !validation.ok} title={dirty ? "Lưu trước khi chơi thử" : undefined} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-accent disabled:opacity-40">
          Chơi thử
        </button>
        <button id="lf-save" type="button" onClick={() => save()} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50">
          <Save className="h-4 w-4" /> {saving ? "Đang lưu…" : "Lưu nháp (Ctrl+S)"}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!dirty || window.confirm("Bỏ các thay đổi chưa lưu?")) onClose();
          }}
          aria-label="Đóng"
          className="rounded-lg border p-1.5 hover:bg-accent"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {message && (
        <p className={`rounded-xl border p-3 text-sm ${message.tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200" : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"}`}>
          {message.text}
        </p>
      )}

      {(topIssues.length > 0 || idTaken) && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4" /> Cần sửa
          </p>
          <ul className="mt-1 list-disc pl-5">
            {idTaken && <li>id: ID đã được dùng</li>}
            {topIssues.map((i) => (
              <li key={i.path + i.message}>
                {i.path}: {i.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <section className={section}>
        <h3 className="font-semibold">Thông tin bài học</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <label className={label}>
            ID bài học
            <input value={lesson.id} disabled={!isNew} onChange={(e) => set({ id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} placeholder="vd. hotel-002" className={field} />
          </label>
          <label className={`${label} md:col-span-2`}>
            Tên bài
            <input value={lesson.title} onChange={(e) => set({ title: e.target.value })} className={field} />
          </label>
          <label className={`${label} md:col-span-3`}>
            Mô tả
            <input value={lesson.description} onChange={(e) => set({ description: e.target.value })} className={field} />
          </label>
          <label className={label}>
            Ngôn ngữ
            <select
              value={lesson.language}
              onChange={(e) => {
                const language = e.target.value as LanguageCode;
                set({ language, locale: LANGUAGES[language].locales[0] });
              }}
              className={field}
            >
              {LANGUAGE_CODES.map((code) => (
                <option key={code} value={code}>
                  {LANGUAGES[code].flag} {LANGUAGES[code].label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Locale (giọng đọc)
            <select value={lesson.locale} onChange={(e) => set({ locale: e.target.value })} className={field}>
              {LANGUAGES[lesson.language].locales.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Cấp độ
            <select value={lesson.level} onChange={(e) => set({ level: e.target.value as Lesson["level"] })} className={field}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Chủ đề
            <input list="lf-categories" value={lesson.category} onChange={(e) => set({ category: e.target.value })} className={field} />
            <datalist id="lf-categories">
              {CATEGORIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label className={label}>
            Tags (cách nhau bằng dấu phẩy)
            <input value={lesson.tags.join(", ")} onChange={(e) => set({ tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} className={field} />
          </label>
          <label className={label}>
            Thời lượng (giây)
            <input type="number" min={0} value={lesson.duration ?? ""} placeholder={`≈ ${estimateDuration(lesson.transcript, lesson.language)}`} onChange={(e) => set({ duration: e.target.value === "" ? undefined : Number(e.target.value) })} className={field} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-violet-600" checked={!!lesson.featured} onChange={(e) => set({ featured: e.target.checked || undefined })} />
            Bài nổi bật
          </label>
        </div>
      </section>

      <section className={section}>
        <h3 className="font-semibold">Nội dung</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className={label}>
            Transcript (nội dung được đọc)
            <textarea value={lesson.transcript} rows={6} lang={lesson.locale} onChange={(e) => set({ transcript: e.target.value })} className={field} />
          </label>
          <label className={label}>
            Bản dịch (tiếng Việt)
            <textarea value={lesson.translation ?? ""} rows={6} onChange={(e) => set({ translation: e.target.value || undefined })} className={field} />
          </label>
        </div>
      </section>

      <section className={section}>
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Từ vựng ({lesson.vocabulary.length})</h3>
          <button type="button" onClick={() => set({ vocabulary: [...lesson.vocabulary, { term: "", meaning: "" }] })} className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs hover:bg-accent">
            <Plus className="h-3.5 w-3.5" /> Thêm từ
          </button>
        </div>
        <div className="mt-3 space-y-2">
          {lesson.vocabulary.map((v, i) => {
            const upd = (patch: Partial<typeof v>) => set({ vocabulary: lesson.vocabulary.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
            return (
              <div key={i} className="grid gap-2 md:grid-cols-[1fr_1fr_1.5fr_1.5fr_auto]">
                <input value={v.term} placeholder="Từ / cụm từ" lang={lesson.locale} onChange={(e) => upd({ term: e.target.value })} className={field} />
                <input value={v.reading ?? ""} placeholder="Cách đọc (tuỳ chọn)" onChange={(e) => upd({ reading: e.target.value || undefined })} className={field} />
                <input value={v.meaning} placeholder="Nghĩa" onChange={(e) => upd({ meaning: e.target.value })} className={field} />
                <input value={v.note ?? ""} placeholder="Ghi chú / giải thích" onChange={(e) => upd({ note: e.target.value || undefined })} className={field} />
                <button type="button" onClick={() => set({ vocabulary: lesson.vocabulary.filter((_, k) => k !== i) })} aria-label="Xoá từ" className="rounded-lg border p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className={section}>
        <h3 className="font-semibold">Âm thanh</h3>
        <div className="mt-3">
          <AudioField lesson={lesson} onChange={(audio) => set({ audio })} onAudioStored={onAudioStored} maxAudioMb={maxAudioMb} />
        </div>
      </section>

      <section className={section}>
        <h3 className="flex items-center gap-2 font-semibold">
          Câu hỏi ({lesson.questions.length}) {validation.ok && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
        </h3>
        <div className="mt-3">
          <QuestionsEditor lesson={lesson} issues={issues} onChange={(questions) => set({ questions })} />
        </div>
      </section>
    </div>
  );
}
