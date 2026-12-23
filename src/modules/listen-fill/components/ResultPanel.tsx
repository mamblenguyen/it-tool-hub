"use client";

/** Tổng kết sau mỗi bài: điểm, độ chính xác, thời gian, câu sai, transcript, từ vựng cần ôn. */
import Link from "@/components/link";
import { Award, BookOpen, Clock, Headphones, RotateCcw, Target, Trophy } from "lucide-react";
import { formatDuration, type AnswerRecord, type Summary } from "../services/scoring";
import type { Lesson, Question } from "../types/lesson";

type Props = {
  lesson: Lesson;
  questions: Question[];
  records: AnswerRecord[];
  summary: Summary;
  modeLabel: string;
  onRestart: () => void;
  onExit: () => void;
  nextLessonHref: string | null;
};

export function ResultPanel({ lesson, questions, records, summary, modeLabel, onRestart, onExit, nextLessonHref }: Props) {
  const wrong = questions.map((q, i) => ({ q, r: records[i] })).filter(({ r }) => r && !r.correct);
  // Từ vựng cần ôn: từ xuất hiện trong các câu làm sai (nếu không có thì gợi ý toàn bộ).
  const wrongText = wrong.map(({ q }) => q.text).join(" ");
  const review = wrong.length ? lesson.vocabulary.filter((v) => wrongText.includes(v.term)) : [];
  const vocabulary = review.length ? review : lesson.vocabulary;
  const grade = summary.accuracy >= 90 ? "Xuất sắc!" : summary.accuracy >= 70 ? "Tốt lắm!" : summary.accuracy >= 50 ? "Khá ổn" : "Cố gắng thêm nhé";

  const stats = [
    { icon: Trophy, label: "XP nhận được", value: `${summary.xp}/${summary.maxXp}` },
    { icon: Target, label: "Chính xác", value: `${Math.round(summary.accuracy)}% (${summary.correct}/${summary.total})` },
    { icon: Clock, label: "Thời gian", value: formatDuration(summary.timeMs) },
    { icon: Headphones, label: "Số lần nghe", value: String(summary.listens) },
    { icon: Award, label: "Chuỗi đúng dài nhất", value: String(summary.bestStreak) },
  ];

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border bg-gradient-to-br from-violet-500/10 via-sky-500/5 to-emerald-500/10 p-6 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          {lesson.title} · {modeLabel}
        </p>
        <p className="mt-2 text-4xl font-bold">{grade}</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-5">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl border bg-card p-3">
              <s.icon className="mx-auto h-5 w-5 text-violet-500" />
              <p className="mt-1 text-lg font-bold tabular-nums">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={onRestart} className="inline-flex items-center gap-2 rounded-xl border bg-background px-4 py-2.5 text-sm font-semibold hover:bg-accent">
            <RotateCcw className="h-4 w-4" /> Chơi lại
          </button>
          {nextLessonHref && (
            <Link href={nextLessonHref} className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500">
              Bài tiếp theo →
            </Link>
          )}
          <button type="button" onClick={onExit} className="rounded-xl border bg-background px-4 py-2.5 text-sm font-semibold hover:bg-accent">
            Về thư viện
          </button>
        </div>
      </section>

      {wrong.length > 0 && (
        <section className="rounded-3xl border bg-card p-5 shadow-sm">
          <h2 className="font-semibold">Những câu cần xem lại ({wrong.length})</h2>
          <ul className="mt-3 space-y-3">
            {wrong.map(({ q, r }) => (
              <li key={q.id} className="rounded-xl border p-3 text-sm">
                <p lang={lesson.locale}>{q.sentence ?? q.text}</p>
                <p className="mt-1">
                  {r.skipped ? <span className="text-muted-foreground">Bỏ qua</span> : <span className="text-red-600 line-through">{r.input}</span>} →{" "}
                  <b className="text-emerald-700 dark:text-emerald-300" lang={lesson.locale}>
                    {q.answer}
                  </b>
                </p>
                {q.explanation && <p className="mt-1 text-xs text-muted-foreground">{q.explanation}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border bg-card p-5 shadow-sm">
          <h2 className="flex items-center gap-2 font-semibold">
            <BookOpen className="h-4 w-4 text-violet-500" /> Transcript đầy đủ
          </h2>
          <p className="mt-3 whitespace-pre-line leading-relaxed" lang={lesson.locale}>
            {lesson.transcript}
          </p>
          {lesson.translation && <p className="mt-3 border-t pt-3 text-sm leading-relaxed text-muted-foreground">{lesson.translation}</p>}
        </section>
        <section className="rounded-3xl border bg-card p-5 shadow-sm">
          <h2 className="font-semibold">{review.length ? "Từ vựng cần học lại" : "Từ vựng của bài"}</h2>
          {vocabulary.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Bài này chưa có danh sách từ vựng.</p>
          ) : (
            <ul className="mt-3 divide-y text-sm">
              {vocabulary.map((v) => (
                <li key={v.term} className="flex flex-wrap items-baseline gap-x-2 py-2">
                  <b lang={lesson.locale}>{v.term}</b>
                  {v.reading && <span className="text-muted-foreground">({v.reading})</span>}
                  <span>— {v.meaning}</span>
                  {v.note && <span className="text-xs text-muted-foreground">{v.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
