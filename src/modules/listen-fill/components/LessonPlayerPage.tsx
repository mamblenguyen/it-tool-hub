"use client";

/** Trang một bài nghe: chọn chế độ chơi → chơi → tổng kết. Hỗ trợ chơi thử bản nháp (?draft=1). */
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Headphones, Info, Play } from "lucide-react";
import { fetchManifest, fetchPublishedLesson } from "../services/catalog";
import { listDrafts } from "../services/drafts";
import { recordPlay } from "../services/progress";
import { PLAY_MODES, questionsFor, type PlayMode } from "../services/questions";
import { summarize } from "../services/scoring";
import { validateLesson } from "../services/validation";
import type { Lesson, LessonSummary } from "../types/lesson";
import { speechSupported } from "../hooks/useVoices";
import { ExercisePlayer } from "./ExercisePlayer";
import { LanguageBadge, LevelBadge, Spinner, formatSeconds } from "./ui";

type Loaded = { lesson: Lesson; next: LessonSummary | null } | { error: string };

export function LessonPlayerPage({ id, draft }: { id: string; draft: boolean }) {
  const router = useRouter();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [mode, setMode] = useState<PlayMode>("lesson");
  const [run, setRun] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (draft) {
          const record = (await listDrafts()).find((d) => d.lesson.id === id);
          const check = record ? validateLesson(record.lesson) : null;
          if (!record) return !cancelled && setLoaded({ error: "Không tìm thấy bản nháp này trong trình duyệt." });
          if (!check?.ok) return !cancelled && setLoaded({ error: `Bản nháp còn lỗi dữ liệu: ${check?.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}` });
          return !cancelled && setLoaded({ lesson: check.lesson, next: null });
        }
        const [lesson, manifest] = await Promise.all([fetchPublishedLesson(id), fetchManifest()]);
        if (cancelled) return;
        if (!lesson) return setLoaded({ error: "Không tìm thấy bài nghe này (có thể đã bị gỡ khỏi thư viện)." });
        const sameLanguage = manifest.lessons.filter((l) => l.language === lesson.language);
        const position = sameLanguage.findIndex((l) => l.id === id);
        setLoaded({ lesson, next: sameLanguage[position + 1] ?? null });
      } catch (error) {
        if (!cancelled) setLoaded({ error: error instanceof Error ? error.message : "Không tải được bài nghe." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, draft]);

  const lesson = loaded && "lesson" in loaded ? loaded.lesson : null;
  const modeQuestions = useMemo(() => (lesson ? Object.fromEntries(PLAY_MODES.map((m) => [m.value, questionsFor(lesson, m.value)])) : {}), [lesson]) as Record<PlayMode, ReturnType<typeof questionsFor>>;
  const [started, setStarted] = useState(false);

  if (!loaded) return <Spinner label="Đang tải bài nghe…" />;
  if ("error" in loaded) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border bg-card p-8 text-center shadow-sm">
        <p className="font-semibold">{loaded.error}</p>
        <Link href={draft ? "/listen-fill/studio" : "/listen-fill"} className="mt-4 inline-block text-sm text-violet-600 hover:underline">
          ← Quay lại
        </Link>
      </div>
    );
  }

  const current = loaded.lesson;
  const questions = modeQuestions[mode] ?? [];
  const modeLabel = PLAY_MODES.find((m) => m.value === mode)?.label ?? "";
  const exit = () => router.push(draft ? "/listen-fill/studio" : "/listen-fill");

  if (started && questions.length > 0) {
    return (
      <ExercisePlayer
        key={run}
        lesson={current}
        questions={questions}
        modeLabel={modeLabel}
        onRestart={() => setRun((n) => n + 1)}
        onExit={exit}
        nextLessonHref={loaded.next ? `/listen-fill/play/${loaded.next.id}` : null}
        onFinish={(records) => {
          if (draft) return; // chơi thử bản nháp không tính vào tiến độ
          recordPlay({ lessonId: current.id, title: current.title, mode: modeLabel, language: current.language, summary: summarize(questions, records) });
        }}
      />
    );
  }

  const usesTts = current.audio.mode === "tts" || !current.audio.src;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href={draft ? "/listen-fill/studio" : "/listen-fill"} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> {draft ? "Quản lý nội dung" : "Thư viện bài nghe"}
      </Link>
      <section className="rounded-3xl border bg-card p-6 shadow-sm">
        {draft && <p className="mb-3 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">Chơi thử bản nháp — kết quả không được tính vào XP.</p>}
        <div className="flex flex-wrap items-center gap-2">
          <LanguageBadge language={current.language} />
          <LevelBadge level={current.level} />
          <span className="text-xs text-muted-foreground">
            {current.category} · {formatSeconds(current.duration)}
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-bold" lang={current.locale}>
          {current.title}
        </h1>
        {current.description && <p className="mt-1 text-sm text-muted-foreground">{current.description}</p>}
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          {usesTts
            ? speechSupported()
              ? "Bài này dùng giọng đọc có sẵn của trình duyệt (không cần tải file). Giọng đọc khác nhau tùy máy và trình duyệt."
              : "Bài này cần giọng đọc của trình duyệt nhưng trình duyệt hiện tại không hỗ trợ. Hãy dùng Chrome, Edge hoặc Safari bản mới."
            : "Bài này có file MP3 — chỉ được tải khi bạn bấm phát."}
        </p>

        <h2 className="mt-6 font-semibold">Chọn chế độ</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {PLAY_MODES.map((m) => {
            const count = modeQuestions[m.value]?.length ?? 0;
            return (
              <button
                key={m.value}
                type="button"
                disabled={count === 0}
                onClick={() => setMode(m.value)}
                className={`rounded-2xl border p-3 text-left transition disabled:opacity-40 ${mode === m.value ? "border-violet-500 bg-violet-500/10 ring-1 ring-violet-500" : "hover:bg-accent"}`}
              >
                <div className="flex items-center justify-between font-semibold">
                  {m.label}
                  <span className="text-xs font-normal text-muted-foreground">{count} câu</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{m.description}</p>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setStarted(true)}
          disabled={questions.length === 0}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 px-5 py-3 font-semibold text-white shadow-lg shadow-violet-600/25 hover:bg-violet-500 disabled:opacity-50"
        >
          <Play className="h-5 w-5" /> Bắt đầu nghe
        </button>
        <p className="mt-3 flex items-center justify-center gap-1 text-xs text-muted-foreground">
          <Headphones className="h-3.5 w-3.5" /> Nên đeo tai nghe để nghe rõ hơn.
        </p>
      </section>
    </div>
  );
}
