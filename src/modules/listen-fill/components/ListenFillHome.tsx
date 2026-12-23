"use client";

/** Thư viện bài nghe (Game Center): giới thiệu, tiến độ, XP, thành tích, bộ lọc và danh sách bài. */
import Link from "@/components/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Award, CheckCircle2, Flame, Headphones, Search, Sparkles, Star, Trophy } from "lucide-react";
import { fetchManifest } from "../services/catalog";
import { achievements, dayStreak, parseProgress, readProgressSnapshot, subscribeProgress } from "../services/progress";
import { LANGUAGES, LEVELS, type LanguageCode, type LessonSummary, type Manifest } from "../types/lesson";
import { LanguageBadge, LevelBadge, Spinner, formatSeconds } from "./ui";

type Filters = { q: string; language: string; level: string; category: string; length: string; status: string; sort: string };
const EMPTY_FILTERS: Filters = { q: "", language: "", level: "", category: "", length: "", status: "", sort: "featured" };

const LENGTHS = [
  { value: "short", label: "Ngắn (< 20 giây)", test: (d: number) => d < 20 },
  { value: "medium", label: "Vừa (20–45 giây)", test: (d: number) => d >= 20 && d <= 45 },
  { value: "long", label: "Dài (> 45 giây)", test: (d: number) => d > 45 },
];

function LessonCard({ lesson, best }: { lesson: LessonSummary; best?: { bestAccuracy: number; completed: boolean } }) {
  return (
    <Link href={`/listen-fill/play/${lesson.id}`} className="group flex flex-col rounded-2xl border bg-card p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md">
      <div className="flex flex-wrap items-center gap-1.5">
        <LanguageBadge language={lesson.language} />
        <LevelBadge level={lesson.level} />
        {lesson.featured && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-label="Nổi bật" />}
        {best?.completed && (
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
            <CheckCircle2 className="h-3.5 w-3.5" /> {best.bestAccuracy}%
          </span>
        )}
      </div>
      <h3 className="mt-2 font-semibold leading-snug group-hover:text-violet-700 dark:group-hover:text-violet-300">{lesson.title}</h3>
      <p className="mt-1 line-clamp-2 flex-1 text-sm text-muted-foreground">{lesson.description}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>{lesson.category}</span>
        <span>{formatSeconds(lesson.duration)}</span>
        <span>{lesson.questionCount} câu</span>
        <span className="ml-auto">{lesson.hasMp3 ? "MP3" : "Giọng đọc"}</span>
      </div>
    </Link>
  );
}

export function ListenFillHome({ defaultLanguage = "" }: { defaultLanguage?: string }) {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>({ ...EMPTY_FILTERS, language: defaultLanguage });
  const progress = parseProgress(useSyncExternalStore(subscribeProgress, readProgressSnapshot, () => ""));

  useEffect(() => {
    let cancelled = false;
    fetchManifest().then(
      (m) => !cancelled && setManifest(m),
      (e: unknown) => !cancelled && setError(e instanceof Error ? e.message : "Không tải được thư viện bài nghe."),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const lessons = useMemo(() => manifest?.lessons ?? [], [manifest]);
  const categories = useMemo(() => [...new Set(lessons.map((l) => l.category))].sort(), [lessons]);
  const languages = useMemo(() => [...new Set(lessons.map((l) => l.language))], [lessons]);
  const filtering = JSON.stringify({ ...filters, sort: "" }) !== JSON.stringify({ ...EMPTY_FILTERS, sort: "" });

  const filtered = useMemo(() => {
    const q = filters.q.trim().toLocaleLowerCase();
    const list = lessons.filter((l) => {
      if (q && ![l.title, l.description, l.category, ...l.tags].join(" ").toLocaleLowerCase().includes(q)) return false;
      if (filters.language && l.language !== filters.language) return false;
      if (filters.level && l.level !== filters.level) return false;
      if (filters.category && l.category !== filters.category) return false;
      if (filters.length && !LENGTHS.find((x) => x.value === filters.length)?.test(l.duration ?? 0)) return false;
      const done = progress.lessons[l.id]?.completed ?? false;
      if (filters.status === "done" && !done) return false;
      if (filters.status === "todo" && done) return false;
      return true;
    });
    const sorters: Record<string, (a: LessonSummary, b: LessonSummary) => number> = {
      featured: (a, b) => Number(!!b.featured) - Number(!!a.featured) || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level),
      newest: (a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
      level: (a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level),
      title: (a, b) => a.title.localeCompare(b.title),
      duration: (a, b) => (a.duration ?? 0) - (b.duration ?? 0),
    };
    return [...list].sort(sorters[filters.sort] ?? sorters.featured);
  }, [lessons, filters, progress.lessons]);

  const completed = lessons.filter((l) => progress.lessons[l.id]?.completed).length;
  const streak = dayStreak(progress.days);
  const badges = achievements(progress);
  const featured = lessons.filter((l) => l.featured).slice(0, 3);
  const newest = [...lessons].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")).slice(0, 3);
  const recentDone = progress.history.slice(0, 5);
  const set = (key: keyof Filters, value: string) => setFilters((f) => ({ ...f, [key]: value }));
  const select = "rounded-xl border bg-background px-3 py-2 text-sm outline-none focus:border-violet-500";

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-violet-500/15 via-sky-500/5 to-emerald-500/10 p-6 md:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-violet-500/20 blur-3xl" />
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-violet-700 dark:text-violet-300">Trò chơi · Luyện nghe ngoại ngữ</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Nghe & điền từ</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Nghe câu nói rồi điền từ còn thiếu, gõ lại cả câu hoặc chép chính tả cả đoạn. Có 4 chế độ, chỉnh được tốc độ đọc (0.75x–1.5x), nghe lại không giới hạn. Đúng liên tiếp được thưởng thêm XP.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            { label: "Bài nghe", value: lessons.length },
            { label: "Ngôn ngữ", value: languages.length },
            { label: "Đã hoàn thành", value: `${completed}/${lessons.length}` },
            { label: "Tổng XP", value: progress.xp },
            { label: "Ngày liên tiếp", value: streak },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl border bg-card/80 p-3 backdrop-blur">
              <p className="text-2xl font-bold tabular-nums">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
        {lessons.length > 0 && (
          <div className="mt-4">
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500" style={{ width: `${(completed / lessons.length) * 100}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Tiến độ học tập: {Math.round((completed / lessons.length) * 100)}% thư viện</p>
          </div>
        )}
      </section>

      {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{error}</div>}
      {!manifest && !error && <Spinner label="Đang tải thư viện bài nghe…" />}
      {manifest && lessons.length === 0 && (
        <div className="rounded-3xl border border-dashed p-10 text-center text-muted-foreground">
          <Headphones className="mx-auto h-8 w-8" />
          <p className="mt-2 font-medium">Thư viện chưa có bài nghe nào.</p>
          <p className="text-sm">Người biên tập có thể thêm bài trong mục Quản lý nội dung rồi xuất bản.</p>
        </div>
      )}

      {lessons.length > 0 && (
        <>
          <section className="rounded-3xl border bg-card p-4 shadow-sm">
            <div className="flex flex-wrap gap-2">
              <label className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input value={filters.q} onChange={(e) => set("q", e.target.value)} placeholder="Tìm theo tên, chủ đề, từ khóa…" className={`${select} w-full pl-9`} aria-label="Tìm bài nghe" />
              </label>
              <select value={filters.language} onChange={(e) => set("language", e.target.value)} className={select} aria-label="Ngôn ngữ">
                <option value="">Mọi ngôn ngữ</option>
                {languages.map((l) => (
                  <option key={l} value={l}>
                    {LANGUAGES[l as LanguageCode]?.label ?? l}
                  </option>
                ))}
              </select>
              <select value={filters.level} onChange={(e) => set("level", e.target.value)} className={select} aria-label="Cấp độ">
                <option value="">Mọi cấp độ</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <select value={filters.category} onChange={(e) => set("category", e.target.value)} className={select} aria-label="Chủ đề">
                <option value="">Mọi chủ đề</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select value={filters.length} onChange={(e) => set("length", e.target.value)} className={select} aria-label="Độ dài">
                <option value="">Mọi độ dài</option>
                {LENGTHS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
              <select value={filters.status} onChange={(e) => set("status", e.target.value)} className={select} aria-label="Trạng thái">
                <option value="">Tất cả</option>
                <option value="todo">Chưa hoàn thành</option>
                <option value="done">Đã hoàn thành</option>
              </select>
              <select value={filters.sort} onChange={(e) => set("sort", e.target.value)} className={select} aria-label="Sắp xếp">
                <option value="featured">Nổi bật trước</option>
                <option value="newest">Mới nhất</option>
                <option value="level">Cấp độ dễ → khó</option>
                <option value="duration">Ngắn → dài</option>
                <option value="title">Tên A → Z</option>
              </select>
              {filtering && (
                <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} className="rounded-xl px-3 py-2 text-sm text-violet-600 hover:bg-accent">
                  Xóa lọc
                </button>
              )}
            </div>
          </section>

          {!filtering && (
            <div className="grid gap-5 lg:grid-cols-3">
              <section className="rounded-3xl border bg-card p-4 shadow-sm">
                <h2 className="flex items-center gap-2 font-semibold">
                  <Star className="h-4 w-4 text-amber-500" /> Bài nổi bật
                </h2>
                <ul className="mt-3 space-y-2 text-sm">
                  {featured.map((l) => (
                    <li key={l.id}>
                      <Link href={`/listen-fill/play/${l.id}`} className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-accent">
                        <span aria-hidden>{LANGUAGES[l.language as LanguageCode]?.flag}</span>
                        <span className="flex-1 truncate">{l.title}</span>
                        <LevelBadge level={l.level} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="rounded-3xl border bg-card p-4 shadow-sm">
                <h2 className="flex items-center gap-2 font-semibold">
                  <Sparkles className="h-4 w-4 text-violet-500" /> Bài mới
                </h2>
                <ul className="mt-3 space-y-2 text-sm">
                  {newest.map((l) => (
                    <li key={l.id}>
                      <Link href={`/listen-fill/play/${l.id}`} className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-accent">
                        <span aria-hidden>{LANGUAGES[l.language as LanguageCode]?.flag}</span>
                        <span className="flex-1 truncate">{l.title}</span>
                        <LevelBadge level={l.level} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="rounded-3xl border bg-card p-4 shadow-sm">
                <h2 className="flex items-center gap-2 font-semibold">
                  <Trophy className="h-4 w-4 text-amber-500" /> Thành tích
                </h2>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {badges.map((b) => (
                    <span key={b.id} title={b.description} className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs ${b.unlocked ? "border-amber-300 bg-amber-50 font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200" : "text-muted-foreground opacity-60"}`}>
                      <Award className="h-3 w-3" /> {b.title}
                    </span>
                  ))}
                </div>
                {recentDone.length > 0 && (
                  <>
                    <p className="mt-4 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Flame className="h-3.5 w-3.5" /> Vừa học
                    </p>
                    <ul className="mt-1 space-y-1 text-xs">
                      {recentDone.map((h) => (
                        <li key={h.date} className="flex justify-between gap-2">
                          <span className="truncate">{h.title}</span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {h.accuracy}% · +{h.xp} XP
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            </div>
          )}

          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {filtering ? `Kết quả lọc (${filtered.length})` : `Tất cả bài nghe (${lessons.length})`}
            </h2>
            {filtered.length === 0 ? (
              <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Không có bài nào khớp bộ lọc.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((l) => (
                  <LessonCard key={l.id} lesson={l} best={progress.lessons[l.id]} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
