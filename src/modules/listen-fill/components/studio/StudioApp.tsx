"use client";

/**
 * Quản lý nội dung (Content Studio) của Nghe & điền từ — chỉ vai trò "Biên tập nội dung" vào được (kiểm tra ở server).
 * Bản nháp và file audio lưu trong IndexedDB của trình duyệt này; muốn đưa lên website phải xuất gói ZIP và deploy.
 */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, BookOpenCheck, Copy, FileWarning, Headphones, Languages, ListChecks, Music, Pencil, Play, Plus, Search, Trash2 } from "lucide-react";
import { fetchAllPublished } from "../../services/catalog";
import { deleteAudio, deleteDraft, listAudio, listDrafts, saveDraft, storageMode, type DraftRecord, type StoredAudio } from "../../services/drafts";
import { downloadJson, mergeLibrary } from "../../services/import-export";
import { validateLesson } from "../../services/validation";
import { LANGUAGES, SCHEMA_VERSION, type Lesson } from "../../types/lesson";
import { LanguageBadge, LevelBadge, Spinner } from "../ui";
import { ExportPanel } from "./ExportPanel";
import { ImportPanel } from "./ImportPanel";
import { LessonEditor } from "./LessonEditor";

type Tab = "overview" | "editor" | "import" | "export" | "publish";

const blankLesson = (): Lesson => ({
  schemaVersion: SCHEMA_VERSION,
  id: "",
  title: "",
  description: "",
  language: "en",
  locale: "en-US",
  level: "A2",
  category: "Daily Life",
  tags: [],
  status: "draft",
  transcript: "",
  translation: "",
  vocabulary: [],
  audio: { mode: "auto", ttsEnabled: true, ttsRate: 1 },
  questions: [],
  createdAt: new Date().toISOString(),
});

export function StudioApp() {
  const router = useRouter();
  const [published, setPublished] = useState<Lesson[] | null>(null);
  const [drafts, setDrafts] = useState<DraftRecord[]>([]);
  const [audio, setAudio] = useState<StoredAudio[]>([]);
  const [mode, setMode] = useState<"indexeddb" | "memory" | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [editing, setEditing] = useState<{ lesson: Lesson; isNew: boolean; key: number } | null>(null);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [d, a] = await Promise.all([listDrafts(), listAudio()]);
    setDrafts(d);
    setAudio(a);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [m] = await Promise.all([storageMode(), reload()]);
      if (!cancelled) setMode(m);
      try {
        const p = await fetchAllPublished();
        if (!cancelled) setPublished(p);
      } catch (e) {
        if (!cancelled) {
          setPublished([]);
          setLoadError(e instanceof Error ? e.message : "Không tải được thư viện đã xuất bản.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const draftLessons = useMemo(() => drafts.map((d) => d.lesson), [drafts]);
  const library = useMemo(() => mergeLibrary(published ?? [], draftLessons), [published, draftLessons]);
  const publishedIds = useMemo(() => new Set((published ?? []).map((l) => l.id)), [published]);
  const draftIds = useMemo(() => new Set(draftLessons.map((l) => l.id)), [draftLessons]);
  const audioKeys = useMemo(() => new Set(audio.map((a) => a.key)), [audio]);

  const rows = useMemo(
    () =>
      library.map((lesson) => {
        const check = validateLesson(lesson);
        const idbKey = lesson.audio.src?.startsWith("idb:") ? lesson.audio.src.slice(4) : null;
        const missingAudio = (lesson.audio.mode === "mp3" && !lesson.audio.src) || (!!idbKey && !audioKeys.has(idbKey));
        return { lesson, issues: check.issues, missingAudio, isDraft: draftIds.has(lesson.id), isPublished: publishedIds.has(lesson.id) };
      }),
    [library, audioKeys, draftIds, publishedIds],
  );

  const stats = {
    lessons: library.length,
    languages: new Set(library.map((l) => l.language)).size,
    questions: library.reduce((sum, l) => sum + l.questions.length, 0),
    audio: audio.length + (published ?? []).filter((l) => l.audio.src && !l.audio.src.startsWith("idb:")).length,
    published: library.filter((l) => l.status === "published").length,
    drafts: library.filter((l) => l.status === "draft").length,
    missingAudio: rows.filter((r) => r.missingAudio).length,
    invalid: rows.filter((r) => r.issues.length > 0).length,
  };

  const notify = (text: string) => {
    setToast(text);
    setTimeout(() => setToast(null), 4000);
  };

  const openEditor = (lesson: Lesson, isNew: boolean) => {
    setEditing({ lesson: structuredClone(lesson), isNew, key: Date.now() });
    setTab("editor");
  };

  const duplicate = async (lesson: Lesson) => {
    let id = `${lesson.id}-copy`;
    for (let n = 2; library.some((l) => l.id === id); n += 1) id = `${lesson.id}-copy-${n}`;
    const copy: Lesson = { ...structuredClone(lesson), id, title: `${lesson.title} (bản sao)`, status: "draft", demo: undefined, featured: undefined, createdAt: new Date().toISOString(), questions: lesson.questions.map((q, i) => ({ ...q, id: `${id}-q${i + 1}` })) };
    await saveDraft(copy);
    await reload();
    notify(`Đã nhân bản thành "${id}".`);
  };

  const removeDraft = async (lesson: Lesson) => {
    const fromPublished = publishedIds.has(lesson.id);
    if (!window.confirm(fromPublished ? `Bỏ các thay đổi nháp của "${lesson.title}" và quay về bản đã xuất bản?` : `Xoá bản nháp "${lesson.title}"? Không thể hoàn tác.`)) return;
    await deleteDraft(lesson.id);
    const key = lesson.audio.src?.startsWith("idb:") ? lesson.audio.src.slice(4) : null;
    if (key && !draftLessons.some((l) => l.id !== lesson.id && l.audio.src === lesson.audio.src)) await deleteAudio(key);
    await reload();
    notify(fromPublished ? "Đã bỏ bản nháp." : "Đã xoá bản nháp.");
  };

  const tabs: Array<{ value: Tab; label: string }> = [
    { value: "overview", label: "Tổng quan & thư viện" },
    ...(editing ? [{ value: "editor" as Tab, label: editing.isNew ? "Bài mới" : `Sửa: ${editing.lesson.title || editing.lesson.id}` }] : []),
    { value: "import", label: "Nhập (Import)" },
    { value: "export", label: "Xuất (Export)" },
    { value: "publish", label: "Hướng dẫn xuất bản" },
  ];

  const filteredRows = rows.filter(({ lesson }) => !query.trim() || `${lesson.id} ${lesson.title} ${lesson.category} ${lesson.tags.join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border bg-gradient-to-br from-violet-500/10 via-sky-500/5 to-amber-500/10 p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-violet-700 dark:text-violet-300">Nghe & điền từ</p>
        <h1 className="mt-1 text-2xl font-bold">Quản lý nội dung (Content Studio)</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Soạn bài nghe, tạo câu hỏi, gán MP3, nhập/xuất JSON. Bản nháp chỉ nằm trong trình duyệt này — người chơi chỉ thấy khi bạn xuất gói ZIP, đưa vào dự án và deploy lại.</p>
        {mode === "memory" && (
          <p className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" /> Trình duyệt không cho dùng IndexedDB (ví dụ chế độ ẩn danh). Bản nháp chỉ giữ tới khi đóng tab — hãy xuất JSON/ZIP trước khi rời trang.
          </p>
        )}
      </section>

      {toast && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">{toast}</p>}

      <nav className="flex flex-wrap gap-1 rounded-2xl border bg-card p-1" aria-label="Mục quản lý">
        {tabs.map((t) => (
          <button key={t.value} type="button" onClick={() => setTab(t.value)} className={`max-w-[16rem] truncate rounded-xl px-3 py-2 text-sm font-medium ${tab === t.value ? "bg-violet-600 text-white" : "hover:bg-accent"}`}>
            {t.label}
          </button>
        ))}
      </nav>

      {published === null ? (
        <Spinner label="Đang tải thư viện…" />
      ) : (
        <>
          {loadError && <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">{loadError} — vẫn có thể làm việc với bản nháp.</p>}

          {tab === "overview" && (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  { icon: BookOpenCheck, label: "Bài học", value: stats.lessons },
                  { icon: Languages, label: "Ngôn ngữ", value: stats.languages },
                  { icon: ListChecks, label: "Câu hỏi", value: stats.questions },
                  { icon: Music, label: "File audio", value: stats.audio },
                  { icon: Headphones, label: "Đánh dấu xuất bản", value: stats.published },
                  { icon: Pencil, label: "Đang nháp", value: stats.drafts },
                  { icon: FileWarning, label: "Thiếu audio", value: stats.missingAudio },
                  { icon: AlertTriangle, label: "Lỗi dữ liệu", value: stats.invalid },
                ].map((s) => (
                  <div key={s.label} className="rounded-2xl border bg-card p-4">
                    <s.icon className="h-4 w-4 text-violet-500" />
                    <p className="mt-1 text-2xl font-bold tabular-nums">{s.value}</p>
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                  </div>
                ))}
              </div>

              <section className="rounded-2xl border bg-card p-4 shadow-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold">Thư viện bài nghe</h2>
                  <label className="relative ml-auto">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm bài…" className="rounded-lg border bg-background py-1.5 pl-8 pr-3 text-sm" />
                  </label>
                  <button type="button" onClick={() => openEditor(blankLesson(), true)} className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-violet-500">
                    <Plus className="h-4 w-4" /> Tạo bài mới
                  </button>
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-2">Bài</th>
                        <th className="pr-2">Ngôn ngữ</th>
                        <th className="pr-2">Câu</th>
                        <th className="pr-2">Âm thanh</th>
                        <th className="pr-2">Trạng thái</th>
                        <th className="text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.map(({ lesson, issues, missingAudio, isDraft, isPublished }) => (
                        <tr key={lesson.id} className="border-t align-top">
                          <td className="py-2 pr-2">
                            <p className="font-medium">
                              {lesson.title}
                              {lesson.demo && <span className="ml-1.5 rounded bg-slate-200 px-1 text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">MẪU</span>}
                            </p>
                            <code className="text-xs text-muted-foreground">{lesson.id}</code>
                            {issues.length > 0 && <p className="text-xs text-red-600">{issues.length} lỗi: {issues[0].path} – {issues[0].message}</p>}
                          </td>
                          <td className="pr-2">
                            <div className="flex flex-wrap gap-1">
                              <LanguageBadge language={lesson.language} />
                              <LevelBadge level={lesson.level} />
                            </div>
                          </td>
                          <td className="pr-2 tabular-nums">{lesson.questions.length}</td>
                          <td className="pr-2 text-xs">{missingAudio ? <span className="text-red-600">Thiếu file</span> : lesson.audio.src ? (lesson.audio.src.startsWith("idb:") ? "MP3 (nháp)" : "MP3") : "Giọng đọc"}</td>
                          <td className="pr-2 text-xs">
                            {isDraft ? <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">{isPublished ? "Nháp (đang sửa bản đã đăng)" : "Nháp mới"}</span> : <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Đang trên website</span>}
                            <p className="mt-0.5 text-muted-foreground">{lesson.status === "published" ? "Đánh dấu: Xuất bản" : "Đánh dấu: Nháp"}</p>
                          </td>
                          <td className="whitespace-nowrap text-right">
                            <button type="button" onClick={() => openEditor(lesson, false)} title="Sửa" className="rounded p-1.5 hover:bg-accent">
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button type="button" onClick={() => duplicate(lesson)} title="Nhân bản" className="rounded p-1.5 hover:bg-accent">
                              <Copy className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => router.push(isDraft ? `/listen-fill/play/${lesson.id}?draft=1` : `/listen-fill/play/${lesson.id}`)}
                              disabled={issues.length > 0}
                              title="Chơi thử"
                              className="rounded p-1.5 hover:bg-accent disabled:opacity-30"
                            >
                              <Play className="h-4 w-4" />
                            </button>
                            <button type="button" onClick={() => downloadJson([lesson], `${lesson.id}.json`)} title="Xuất JSON" className="rounded p-1.5 text-xs font-semibold hover:bg-accent">
                              {"{}"}
                            </button>
                            {isDraft && (
                              <button type="button" onClick={() => removeDraft(lesson)} title={isPublished ? "Bỏ bản nháp" : "Xoá bản nháp"} className="rounded p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30">
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {filteredRows.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Chưa có bài nào. Bấm “Tạo bài mới” hoặc nhập từ JSON.</p>}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Bài đã đăng trên website không xoá được ở đây: hãy xuất gói không chứa bài đó (hoặc sửa file JSON trong dự án) rồi deploy lại.</p>
              </section>
            </>
          )}

          {tab === "editor" && editing && (
            <LessonEditor
              key={editing.key}
              initial={editing.lesson}
              isNew={editing.isNew}
              takenIds={new Set(library.map((l) => l.id))}
              onSave={async (lesson) => {
                await saveDraft(lesson);
                await reload();
                setEditing((current) => (current ? { ...current, lesson, isNew: false } : current));
              }}
              onClose={() => {
                setEditing(null);
                setTab("overview");
              }}
              onPreview={(lesson) => router.push(`/listen-fill/play/${lesson.id}?draft=1`)}
              onAudioStored={reload}
            />
          )}

          {tab === "import" && (
            <ImportPanel
              library={library}
              onImportLessons={async (lessons) => {
                for (const lesson of lessons) await saveDraft(lesson);
                await reload();
                notify(`Đã nhập ${lessons.length} bài vào bản nháp.`);
              }}
              onAssignAudio={async (assignments) => {
                for (const { lessonId, key } of assignments) {
                  const lesson = library.find((l) => l.id === lessonId);
                  if (!lesson) continue;
                  const previous = lesson.audio.src?.startsWith("idb:") ? lesson.audio.src.slice(4) : null;
                  await saveDraft({ ...lesson, audio: { ...lesson.audio, src: `idb:${key}`, mode: lesson.audio.mode === "tts" ? "auto" : lesson.audio.mode } });
                  if (previous && previous !== key) await deleteAudio(previous);
                }
                await reload();
              }}
            />
          )}

          {tab === "export" && <ExportPanel library={library} audio={audio} />}

          {tab === "publish" && (
            <section className="rounded-2xl border bg-card p-5 text-sm leading-relaxed shadow-xs">
              <h2 className="text-lg font-semibold">Đưa bài nghe lên website (Vercel)</h2>
              <p className="mt-1 text-muted-foreground">Website chạy trên Vercel không có nơi lưu file cố định, nên bài nghe được xuất bản bằng cách đưa file vào mã nguồn dự án:</p>
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                <li>
                  Vào <b>Xuất (Export)</b> → <b>Xuất gói đầy đủ</b>. Tải về file <code>listen-fill-export-….zip</code>.
                </li>
                <li>
                  Giải nén toàn bộ vào thư mục <code>public/listen-fill-data/</code> của dự án (ghi đè <code>manifest.json</code> và <code>lessons/*.json</code>; file audio cũ không có trong gói vẫn được giữ).
                </li>
                <li>
                  Kiểm tra mỗi đường dẫn <code>audio.src</code> trong <code>lessons/*.json</code> trỏ đúng tới file trong <code>public/listen-fill-data/audio/</code>.
                </li>
                <li>
                  Chạy thử ở máy: <code>npm run dev</code> → mở <code>/listen-fill</code>, nghe thử vài bài.
                </li>
                <li>
                  Commit và đẩy lên GitHub: <code>git add public/listen-fill-data &amp;&amp; git commit -m &quot;Cập nhật bài nghe&quot; &amp;&amp; git push</code>. Vercel tự deploy lại.
                </li>
                <li>Sau khi deploy xong, bạn có thể bỏ các bản nháp đã xuất bản trong thư viện (biểu tượng thùng rác) để danh sách gọn lại.</li>
              </ol>
              <p className="mt-4 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                Lưu ý: nên nén MP3 ở 64–128 kbps (mỗi phút ≈ 0,5–1 MB). Vercel gói miễn phí giới hạn tổng dung lượng mỗi lần deploy; thư viện hàng nghìn bài nên dùng giọng đọc trình duyệt cho phần lớn bài và chỉ dùng MP3 khi thật cần.{" "}
                Ngôn ngữ hỗ trợ: {Object.values(LANGUAGES).map((l) => l.label).join(", ")}.
              </p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
