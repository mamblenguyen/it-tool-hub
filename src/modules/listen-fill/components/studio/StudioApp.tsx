"use client";

/**
 * Quản lý nội dung (Content Studio) của Nghe & điền từ — chỉ vai trò "Biên tập nội dung" vào được (kiểm tra ở server).
 * Bản nháp và file audio lưu trong IndexedDB của trình duyệt này; bấm "Xuất bản" để đưa bài (kèm MP3) lên website ngay
 * (lưu trong database, /api/listen-fill/publish). Gói ZIP vẫn dùng được để sao lưu / chuyển giữa các máy.
 */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, BookOpenCheck, CloudOff, CloudUpload, Copy, FileWarning, Headphones, Languages, ListChecks, Loader2, Music, Pencil, Play, Plus, Search, Trash2 } from "lucide-react";
import { fetchAllPublished, invalidateCatalog, publishedInDatabase } from "../../services/catalog";
import { deleteAudio, deleteDraft, getAudio, listAudio, listDrafts, saveDraft, storageMode, type DraftRecord, type StoredAudio } from "../../services/drafts";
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

export function StudioApp({ maxAudioMb = 4 }: { maxAudioMb?: number }) {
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
  /** Bài đang lưu trong database (xuất bản từ Studio) — gỡ được khỏi website */
  const [dbIds, setDbIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPublished = useCallback(async () => {
    const [p, ids] = await Promise.all([fetchAllPublished(), publishedInDatabase()]);
    setPublished(p);
    setDbIds(ids);
  }, []);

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
        const [p, ids] = await Promise.all([fetchAllPublished(), publishedInDatabase()]);
        if (!cancelled) {
          setPublished(p);
          setDbIds(ids);
        }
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

  /** Đưa bài lên website: gửi bài (và MP3 nếu đang nằm trong bản nháp) lên server, rồi bỏ bản nháp. */
  const publish = async (lesson: Lesson) => {
    const check = validateLesson(lesson);
    if (!check.ok) return notify(`Chưa xuất bản được: ${check.issues[0].path} – ${check.issues[0].message}`);
    setBusyId(lesson.id);
    try {
      const fd = new FormData();
      const key = lesson.audio.src?.startsWith("idb:") ? lesson.audio.src.slice(4) : null;
      if (key) {
        const stored = await getAudio(key);
        if (!stored) throw new Error("Không tìm thấy file MP3 của bản nháp trong trình duyệt này. Hãy gán lại file.");
        if (stored.size > maxAudioMb * 1024 * 1024) throw new Error(`File audio lớn hơn ${maxAudioMb} MB. Hãy nén MP3 ở 64 kbps rồi gán lại.`);
        fd.set("audio", stored.blob, stored.name);
      }
      fd.set("lesson", JSON.stringify({ ...check.lesson, status: "published" }));
      const response = await fetch("/api/listen-fill/publish", { method: "POST", body: fd });
      const result = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!response.ok || !result.ok) throw new Error(result.message ?? `Máy chủ trả về lỗi ${response.status}`);
      if (draftIds.has(lesson.id)) await deleteDraft(lesson.id);
      if (key && !draftLessons.some((l) => l.id !== lesson.id && l.audio.src === lesson.audio.src)) await deleteAudio(key);
      invalidateCatalog();
      await Promise.all([reload(), loadPublished()]);
      notify(`Đã xuất bản "${lesson.title}". Người chơi thấy bài ngay.`);
    } catch (e) {
      notify(`Chưa xuất bản được: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusyId(null);
    }
  };

  const unpublish = async (lesson: Lesson) => {
    if (!window.confirm(`Gỡ "${lesson.title}" khỏi website? Người chơi sẽ không thấy bài này nữa (tiến độ đã chơi vẫn giữ).`)) return;
    setBusyId(lesson.id);
    try {
      const response = await fetch(`/api/listen-fill/lessons/${encodeURIComponent(lesson.id)}`, { method: "DELETE" });
      const result = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!response.ok || !result.ok) throw new Error(result.message ?? `Máy chủ trả về lỗi ${response.status}`);
      invalidateCatalog();
      await loadPublished();
      notify(`Đã gỡ "${lesson.title}" khỏi website.`);
    } catch (e) {
      notify(`Chưa gỡ được: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusyId(null);
    }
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
    { value: "publish", label: "Cách xuất bản" },
  ];

  const filteredRows = rows.filter(({ lesson }) => !query.trim() || `${lesson.id} ${lesson.title} ${lesson.category} ${lesson.tags.join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border bg-gradient-to-br from-violet-500/10 via-sky-500/5 to-amber-500/10 p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-violet-700 dark:text-violet-300">Nghe & điền từ</p>
        <h1 className="mt-1 text-2xl font-bold">Quản lý nội dung (Content Studio)</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Soạn bài nghe, tạo câu hỏi, gán MP3, nhập/xuất JSON. Bản nháp nằm trong trình duyệt này; bấm <b>Xuất bản</b> (biểu tượng đám mây) để đưa bài lên website — người chơi thấy ngay, không cần deploy lại.</p>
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
                            {isDraft ? <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">{isPublished ? "Nháp (đang sửa bản đã đăng)" : "Nháp — chưa lên website"}</span> : <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Đang trên website</span>}
                            <p className="mt-0.5 text-muted-foreground">{dbIds.has(lesson.id) ? "Xuất bản từ Studio" : lesson.demo ? "Bài mẫu hệ thống" : isPublished ? "Trong mã nguồn" : ""}</p>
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
                            {isDraft && (
                              <button type="button" onClick={() => publish(lesson)} disabled={issues.length > 0 || missingAudio || busyId !== null} title={issues.length ? "Sửa lỗi dữ liệu trước khi xuất bản" : missingAudio ? "Gán file audio trước khi xuất bản" : "Xuất bản lên website"} className="rounded p-1.5 text-violet-600 hover:bg-violet-50 disabled:opacity-30 dark:hover:bg-violet-950/30">
                                {busyId === lesson.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}
                              </button>
                            )}
                            {!isDraft && dbIds.has(lesson.id) && (
                              <button type="button" onClick={() => unpublish(lesson)} disabled={busyId !== null} title="Gỡ khỏi website" className="rounded p-1.5 text-amber-600 hover:bg-amber-50 disabled:opacity-30 dark:hover:bg-amber-950/30">
                                {busyId === lesson.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudOff className="h-4 w-4" />}
                              </button>
                            )}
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
                <p className="mt-2 text-xs text-muted-foreground">Sửa một bài đang trên website sẽ tạo bản nháp; bấm Xuất bản để cập nhật. Bài mẫu hệ thống không gỡ được, nhưng có thể sửa rồi xuất bản để thay thế.</p>
              </section>
            </>
          )}

          {tab === "editor" && editing && (
            <LessonEditor
              key={editing.key}
              initial={editing.lesson}
              isNew={editing.isNew}
              takenIds={new Set(library.map((l) => l.id))}
              maxAudioMb={maxAudioMb}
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
              <h2 className="text-lg font-semibold">Đưa bài nghe lên website</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                <li>Soạn bài ở <b>Tạo bài mới</b> (hoặc nhập từ JSON), gán MP3 nếu có — không có MP3 thì dùng giọng đọc của trình duyệt.</li>
                <li>Bấm <b>Chơi thử</b> (▶) để kiểm tra câu hỏi và đáp án.</li>
                <li>
                  Bấm <b>Xuất bản</b> (<CloudUpload className="inline h-4 w-4 text-violet-600" />) ở dòng của bài. Bài và file audio được lưu trên máy chủ, người chơi thấy ngay; bản nháp được dọn khỏi trình duyệt.
                </li>
                <li>
                  Muốn sửa bài đã đăng: bấm Sửa → lưu (tạo bản nháp) → Xuất bản lại. Muốn ẩn bài: bấm <b>Gỡ khỏi website</b> (<CloudOff className="inline h-4 w-4 text-amber-600" />).
                </li>
              </ol>
              <p className="mt-4 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                File audio tối đa <b>{maxAudioMb} MB</b> mỗi bài (Super Admin chỉnh ở Cài đặt công cụ; trên Vercel tối đa 4 MB). Nén MP3 ở 64 kbps: mỗi phút ≈ 0,5 MB, nên 4 MB ≈ 8 phút.
                Tab <b>Xuất (Export)</b> vẫn tạo gói ZIP để sao lưu hoặc chuyển bài sang máy khác. Ngôn ngữ hỗ trợ: {Object.values(LANGUAGES).map((l) => l.label).join(", ")}.
              </p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
