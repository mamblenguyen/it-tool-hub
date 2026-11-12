"use client";

/**
 * Màn chơi: nghe → trả lời → xem kết quả từng câu → tổng kết.
 * Phím tắt: Enter = kiểm tra / câu tiếp; Space = phát/tạm dừng (khi không ở ô nhập);
 * Ctrl + Space = phát/tạm dừng (kể cả khi đang gõ); Ctrl + R = nghe lại; Esc = đóng gợi ý.
 */
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Flame, Lightbulb, SkipForward, Sparkles, XCircle } from "lucide-react";
import { AudioPanel, type AudioController } from "./AudioPanel";
import { checkAnswer, summarize, xpFor, type AnswerRecord, type CheckResult } from "../services/scoring";
import { BLANK, QUESTION_TYPE_LABEL, type Lesson, type Question } from "../types/lesson";
import { NO_SPACE_LANGUAGES } from "../utils/text";
import { ResultPanel } from "./ResultPanel";

type Props = {
  lesson: Lesson;
  questions: Question[];
  modeLabel: string;
  onRestart: () => void;
  onExit: () => void;
  nextLessonHref: string | null;
  onFinish: (records: AnswerRecord[]) => void;
};

/** Gợi ý mặc định khi câu hỏi không có gợi ý: chữ cái đầu + số ký tự. */
function fallbackHint(question: Question, lesson: Lesson) {
  const chars = Array.from(question.answer);
  if (NO_SPACE_LANGUAGES.has(lesson.language)) return `Bắt đầu bằng “${chars[0]}”, gồm ${chars.length} ký tự.`;
  const words = question.answer.split(/\s+/);
  return `${words.length > 1 ? `${words.length} từ, ` : ""}bắt đầu bằng “${chars[0]}”, dài ${chars.length} ký tự.`;
}

export function ExercisePlayer({ lesson, questions, modeLabel, onRestart, onExit, nextLessonHref, onFinish }: Props) {
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState("");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [skipped, setSkipped] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const [records, setRecords] = useState<AnswerRecord[]>([]);
  const [listens, setListens] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [voiceName, setVoiceName] = useState<string | undefined>(undefined);
  const [autoPlay, setAutoPlay] = useState(false);
  const [finished, setFinished] = useState(false);
  const startedAt = useRef(0);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const audioRef = useRef<AudioController | null>(null);

  const question = questions[index];
  const answered = result !== null || skipped;
  const streak = (() => {
    let n = 0;
    for (let i = records.length - 1; i >= 0 && records[i].correct; i -= 1) n += 1;
    return n;
  })();
  const xp = records.reduce((sum, r) => sum + r.xp, 0);
  const isBlank = question?.type === "missing-word" || question?.type === "missing-phrase";

  useEffect(() => {
    startedAt.current = Date.now();
    inputRef.current?.focus();
  }, [index]);

  const record = (correct: boolean, wasSkipped: boolean) => {
    const nextStreak = correct ? streak + 1 : 0;
    const entry: AnswerRecord = {
      questionId: question.id,
      input,
      correct,
      skipped: wasSkipped,
      hintUsed,
      listens,
      timeMs: Date.now() - startedAt.current,
      xp: xpFor(question, correct, hintUsed, nextStreak),
    };
    setRecords((current) => [...current, entry]);
  };

  const check = () => {
    if (answered || !input.trim()) return;
    const checked = checkAnswer(question, input, lesson.language);
    setResult(checked);
    record(checked.correct, false);
  };

  const skip = () => {
    if (answered) return;
    setSkipped(true);
    record(false, true);
  };

  const next = () => {
    if (!answered) return;
    if (index + 1 >= questions.length) {
      setFinished(true);
      onFinish(records);
      return;
    }
    setIndex(index + 1);
    setInput("");
    setResult(null);
    setSkipped(false);
    setHintOpen(false);
    setHintUsed(false);
    setListens(0);
    setAutoPlay(true);
  };

  const actionsRef = useRef({ check, next, answered });
  useEffect(() => {
    actionsRef.current = { check, next, answered };
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if (event.key === "Escape") {
        setHintOpen(false);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.code === "Space") {
        event.preventDefault();
        audioRef.current?.toggle();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "r") {
        event.preventDefault();
        audioRef.current?.replay();
        return;
      }
      if (event.code === "Space" && !typing && target?.tagName !== "BUTTON") {
        event.preventDefault();
        audioRef.current?.toggle();
        return;
      }
      // Enter: kiểm tra; khi đã có kết quả thì sang câu tiếp. Shift+Enter trong ô nhiều dòng = xuống dòng.
      if (event.key === "Enter" && !event.shiftKey && (typing || !target || target === document.body)) {
        if (target?.tagName === "SELECT") return;
        event.preventDefault();
        if (actionsRef.current.answered) actionsRef.current.next();
        else actionsRef.current.check();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (finished) {
    return <ResultPanel lesson={lesson} questions={questions} records={records} summary={summarize(questions, records)} modeLabel={modeLabel} onRestart={onRestart} onExit={onExit} nextLessonHref={nextLessonHref} />;
  }
  if (!question) return null;

  const [before, after] = isBlank && question.sentence ? question.sentence.split(BLANK) : ["", ""];
  const blankWidth = Math.max(6, Array.from(question.answer).length * (NO_SPACE_LANGUAGES.has(lesson.language) ? 2 : 1) + 2);
  const correct = result?.correct ?? false;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
      <section className="rounded-3xl border bg-card p-5 shadow-sm md:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600 dark:text-violet-300">{QUESTION_TYPE_LABEL[question.type]}</p>
            <p className="text-sm text-muted-foreground">
              Câu {index + 1}/{questions.length} · {modeLabel}
            </p>
          </div>
          <div className="h-2 w-40 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={index + (answered ? 1 : 0)} aria-valuemax={questions.length}>
            <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${((index + (answered ? 1 : 0)) / questions.length) * 100}%` }} />
          </div>
        </div>

        <div className="mt-5">
          <AudioPanel
            key={question.id}
            lesson={lesson}
            question={question}
            speed={speed}
            onSpeedChange={setSpeed}
            voiceName={voiceName}
            onVoiceChange={setVoiceName}
            autoPlay={autoPlay}
            onListen={() => setListens((n) => n + 1)}
            controllerRef={audioRef}
          />
          <p className="mt-2 text-xs text-muted-foreground">Đã nghe {listens} lần · Space hoặc Ctrl+Space: phát/tạm dừng · Ctrl+R: nghe lại</p>
        </div>

        <div className="mt-6">
          {isBlank ? (
            <p className="text-xl leading-[2.6rem] md:text-2xl md:leading-[3rem]" lang={lesson.locale}>
              {before}
              <input
                ref={(el) => {
                  inputRef.current = el;
                }}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                disabled={answered}
                aria-label="Từ còn thiếu"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                lang={lesson.locale}
                style={{ width: `${blankWidth}ch` }}
                className={`mx-1 inline-block border-b-2 bg-transparent px-1 text-center font-semibold outline-none transition ${
                  answered ? (correct ? "border-emerald-500 text-emerald-600" : "border-red-500 text-red-600 line-through") : "border-violet-400 focus:border-violet-600"
                }`}
              />
              {after}
            </p>
          ) : (
            <textarea
              ref={(el) => {
                inputRef.current = el;
              }}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              disabled={answered}
              rows={question.type === "dictation" ? 5 : 2}
              lang={lesson.locale}
              autoComplete="off"
              spellCheck={false}
              placeholder={question.type === "dictation" ? "Gõ lại toàn bộ đoạn bạn nghe được…" : "Gõ lại cả câu bạn nghe được…"}
              aria-label="Câu trả lời"
              className="w-full rounded-2xl border bg-background px-4 py-3 text-lg outline-none focus:border-violet-500 disabled:opacity-80"
            />
          )}
        </div>

        {hintOpen && !answered && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{question.hint || fallbackHint(question, lesson)} (dùng gợi ý: nhận một nửa điểm)</span>
          </div>
        )}

        {answered && (
          <div className={`mt-5 rounded-2xl border p-4 ${correct ? "border-emerald-300 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30" : "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/30"}`} role="status">
            <div className="flex items-center gap-2 font-semibold">
              {correct ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <XCircle className="h-5 w-5 text-red-600" />}
              {correct ? `Chính xác! +${records[records.length - 1]?.xp ?? 0} XP` : skipped ? "Đã bỏ qua" : "Chưa đúng"}
            </div>
            {!correct && (
              <p className="mt-2 text-sm">
                Đáp án: <b lang={lesson.locale}>{question.answer}</b>
                {question.acceptedAnswers.length > 1 && <span className="text-muted-foreground"> (cũng chấp nhận: {question.acceptedAnswers.filter((a) => a !== question.answer).join(" · ")})</span>}
              </p>
            )}
            {!correct && !skipped && result && !isBlank && result.diff.total > 0 && (
              <div className="mt-2 text-sm" lang={lesson.locale}>
                <span className="text-muted-foreground">
                  So sánh ({result.diff.matched}/{result.diff.total} {NO_SPACE_LANGUAGES.has(lesson.language) ? "ký tự" : "từ"} đúng):{" "}
                </span>
                {result.diff.tokens.map((token, i) => (
                  <span
                    key={i}
                    className={`${NO_SPACE_LANGUAGES.has(lesson.language) ? "" : "mr-1"} ${token.status === "correct" ? "text-emerald-700 dark:text-emerald-300" : token.status === "missing" ? "rounded bg-amber-200/70 px-0.5 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200" : "text-red-600 line-through"}`}
                    title={token.status === "missing" ? "Thiếu" : token.status === "extra" ? "Thừa / sai" : "Đúng"}
                  >
                    {token.text}
                  </span>
                ))}
              </div>
            )}
            <p className="mt-2 text-sm text-foreground/80" lang={lesson.locale}>
              Câu đầy đủ: “{question.text}”
            </p>
            {question.translation && <p className="mt-1 text-sm text-muted-foreground">Dịch: {question.translation}</p>}
            {question.explanation && <p className="mt-1 text-sm text-muted-foreground">Giải thích: {question.explanation}</p>}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {!answered ? (
            <>
              <button type="button" onClick={check} disabled={!input.trim()} className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50">
                Kiểm tra (Enter)
              </button>
              <button
                type="button"
                onClick={() => {
                  setHintOpen(true);
                  setHintUsed(true);
                }}
                disabled={hintOpen}
                className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-medium hover:bg-accent disabled:opacity-50"
              >
                <Lightbulb className="h-4 w-4" /> Gợi ý
              </button>
              <button type="button" onClick={skip} className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent">
                <SkipForward className="h-4 w-4" /> Bỏ qua
              </button>
            </>
          ) : (
            <button type="button" onClick={next} autoFocus className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500">
              {index + 1 >= questions.length ? "Xem kết quả (Enter)" : "Câu tiếp theo (Enter)"}
            </button>
          )}
          <button type="button" onClick={onExit} className="ml-auto text-sm text-muted-foreground hover:text-foreground">
            Thoát bài
          </button>
        </div>
      </section>

      <aside className="space-y-4">
        <div className="rounded-3xl border bg-card p-5 text-center shadow-sm">
          <p className="text-sm font-semibold text-muted-foreground">XP bài này</p>
          <p className="mt-1 text-5xl font-bold tabular-nums text-violet-600 dark:text-violet-300">{xp}</p>
          <p className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-orange-600 dark:text-orange-300">
            <Flame className="h-4 w-4" /> Chuỗi đúng: {streak}
          </p>
        </div>
        <div className="rounded-3xl border bg-card p-5 shadow-sm">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-violet-500" /> {lesson.title}
          </p>
          <ol className="mt-3 flex flex-wrap gap-1.5" aria-label="Kết quả từng câu">
            {questions.map((q, i) => {
              const r = records[i];
              return (
                <li
                  key={q.id}
                  title={`Câu ${i + 1}`}
                  className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs font-semibold ${r ? (r.correct ? "bg-emerald-500 text-white" : "bg-red-500 text-white") : i === index ? "border-2 border-violet-500" : "bg-muted text-muted-foreground"}`}
                >
                  {i + 1}
                </li>
              );
            })}
          </ol>
        </div>
      </aside>
    </div>
  );
}
