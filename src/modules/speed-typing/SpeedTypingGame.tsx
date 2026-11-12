"use client";

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronRight, Keyboard as KeyboardIcon, Lock, RotateCcw, Target, Timer, Trophy, Zap } from "lucide-react";
import { computeStats, consistency, createSession, finalize, pacePosition, recordSample, updateTyped, type Sample, type Session, type Stats } from "./engine";
import { createSyncedStore } from "@/core/synced-store";
import { generateText, LEVELS, passed, speedRank, type Language, type Level } from "./content";
import { HOME_ROW, KEYBOARD_ROWS, keyForChar } from "./keyboard";

/* --------------------------------- Chế độ chơi --------------------------------- */

type Limit = { kind: "time"; seconds: number } | { kind: "words"; count: number };
type Mode = { type: "level"; levelId: number } | { type: "free"; limit: Limit; punctuation: boolean; numbers: boolean };

const LANGUAGES: Array<{ value: Language; label: string }> = [
  { value: "vi", label: "Tiếng Việt" },
  { value: "en", label: "English" },
  { value: "code", label: "Code" },
];
const TIME_OPTIONS = [15, 30, 60, 120];
const WORD_OPTIONS = [10, 25, 50, 100];
/** Đủ chữ cho người gõ ~170 WPM; chế độ tính giờ còn tự nối thêm khi gần hết. */
const CHARS_PER_SECOND = 14;

const levelOf = (mode: Mode): Level | null => (mode.type === "level" ? LEVELS.find((l) => l.id === mode.levelId) ?? LEVELS[0] : null);
const languageFor = (mode: Mode, language: Language): Language => levelOf(mode)?.fixedLanguage ?? language;
const timeLimit = (mode: Mode): number | null => (mode.type === "level" ? levelOf(mode)!.seconds : mode.limit.kind === "time" ? mode.limit.seconds : null);

function modeKey(mode: Mode, language: Language) {
  const lang = languageFor(mode, language);
  if (mode.type === "level") return `level-${mode.levelId}-${lang}`;
  return `free-${lang}-${mode.limit.kind}${mode.limit.kind === "time" ? mode.limit.seconds : mode.limit.count}-${mode.punctuation ? "p" : ""}${mode.numbers ? "n" : ""}`;
}

function modeLabel(mode: Mode, language: Language) {
  const lang = LANGUAGES.find((l) => l.value === languageFor(mode, language))?.label ?? "";
  if (mode.type === "level") {
    const level = levelOf(mode)!;
    return `Cấp ${level.id} · ${level.name} · ${lang}`;
  }
  const limit = mode.limit.kind === "time" ? `${mode.limit.seconds} giây` : `${mode.limit.count} từ`;
  return `Luyện tự do · ${lang} · ${limit}${mode.punctuation ? " · dấu câu" : ""}${mode.numbers ? " · số" : ""}`;
}

function buildText(mode: Mode, language: Language, seed: number): string {
  const lang = languageFor(mode, language);
  const level = levelOf(mode);
  if (level) return generateText({ language: lang, kind: level.kind, minLength: level.seconds * CHARS_PER_SECOND, seed });
  if (mode.type === "free" && mode.limit.kind === "words") {
    const text = generateText({ language: lang, kind: lang === "code" ? "code" : "words", minLength: mode.limit.count * 14, punctuation: mode.punctuation, numbers: mode.numbers, seed });
    return text.split(" ").slice(0, mode.limit.count).join(" ");
  }
  const seconds = timeLimit(mode) ?? 60;
  return generateText({ language: lang, kind: lang === "code" ? "code" : "words", minLength: seconds * CHARS_PER_SECOND, punctuation: mode.type === "free" && mode.punctuation, numbers: mode.type === "free" && mode.numbers, seed });
}

/* ------------------------------ Lưu kết quả (theo tài khoản) ------------------------------ */

type Result = {
  id: string;
  date: string;
  modeKey: string;
  label: string;
  wpm: number;
  raw: number;
  cpm: number;
  accuracy: number;
  consistency: number;
  errors: number;
  seconds: number;
  levelId?: number;
  passed?: boolean;
};
type Store = { unlocked: number; best: Record<string, Result>; history: Result[]; updatedAt?: string };

/** Kỷ lục / lịch sử lưu theo tài khoản (database), bản đệm trên trình duyệt — xem src/core/synced-store.ts. */
const store$ = createSyncedStore({ tool: "speed-typing", key: "progress", storageKey: "speed-typing:v1" });
const EMPTY_STORE: Store = { unlocked: 1, best: {}, history: [] };

function writeStore(store: Store) {
  store$.write(JSON.stringify({ ...store, updatedAt: new Date().toISOString() }));
}

function parseStore(raw: string, maxHistory: number): Store {
  if (!raw) return EMPTY_STORE;
  try {
    const parsed = JSON.parse(raw) as Partial<Store>;
    return { unlocked: Math.max(1, Math.min(LEVELS.length, Number(parsed.unlocked) || 1)), best: parsed.best ?? {}, history: Array.isArray(parsed.history) ? parsed.history.slice(0, maxHistory) : [] };
  } catch {
    return EMPTY_STORE;
  }
}

/* --------------------------------- Thành phần giao diện --------------------------------- */

function Gauge({ value, max, label, sublabel, color, size = "lg", suffix = "" }: { value: number; max: number; label: string; sublabel: string; color: string; size?: "lg" | "md"; suffix?: string }) {
  const fraction = Math.max(0, Math.min(1, value / max)) * 100;
  const width = size === "lg" ? 220 : 170;
  return (
    <div className="relative flex flex-col items-center" style={{ width }}>
      <svg viewBox="0 0 200 112" className="w-full" aria-hidden>
        <path d="M 16 100 A 84 84 0 0 1 184 100" fill="none" stroke="rgba(148,163,184,0.15)" strokeWidth="10" strokeLinecap="round" />
        <path
          d="M 16 100 A 84 84 0 0 1 184 100"
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${fraction} 100`}
          style={{ filter: `drop-shadow(0 0 6px ${color}) drop-shadow(0 0 14px ${color})`, transition: "stroke-dasharray 0.25s ease" }}
        />
      </svg>
      <div className="absolute inset-x-0 top-[34%] flex flex-col items-center">
        <span className="text-[11px] font-medium uppercase tracking-[0.25em] text-slate-300">{label}</span>
        <span className={`${size === "lg" ? "text-5xl" : "text-4xl"} font-bold tabular-nums`} style={{ color, textShadow: `0 0 18px ${color}` }}>
          {Math.round(value)}
          {suffix}
        </span>
      </div>
      <span className="-mt-1 text-[11px] uppercase tracking-[0.2em] text-slate-400">{sublabel}</span>
    </div>
  );
}

function VirtualKeyboard({ nextChar }: { nextChar: string | undefined }) {
  const { key, shift } = keyForChar(nextChar);
  return (
    <div className="mx-auto hidden w-full max-w-3xl select-none flex-col gap-1.5 md:flex" aria-hidden>
      {KEYBOARD_ROWS.map((row, r) => (
        <div key={r} className="flex justify-center gap-1.5">
          {row.map((k) => {
            const active = k.id === key || k.id === shift;
            const home = HOME_ROW.has(k.id);
            return (
              <div
                key={k.id}
                style={{ flex: `${k.width ?? 1} 1 0` }}
                className={`flex h-10 items-center justify-center rounded-lg border text-sm font-medium transition-all duration-100 ${
                  active
                    ? "border-cyan-300 bg-cyan-400/20 text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.75)]"
                    : home
                      ? "border-indigo-400/50 bg-indigo-500/10 text-indigo-200 shadow-[0_0_8px_rgba(129,140,248,0.35)]"
                      : "border-slate-600/50 bg-slate-800/30 text-slate-400"
                }`}
              >
                {k.label}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

type Token = { start: number; text: string };

function wordsOf(text: string): Token[] {
  const tokens: Token[] = [];
  const re = /\S+\s?|\s/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) tokens.push({ start: match.index, text: match[0] });
  return tokens;
}

function TypingText({ session, ghost, caretRef, innerRef, active }: { session: Session; ghost: number | null; caretRef: React.RefObject<HTMLSpanElement | null>; innerRef: React.RefObject<HTMLDivElement | null>; active: boolean }) {
  const tokens = useMemo(() => wordsOf(session.target), [session.target]);
  const caret = session.typed.length;
  // Chỉ dựng phần chữ quanh con trỏ để nhẹ khi bài rất dài.
  const visibleEnd = caret + 500;
  return (
    <div ref={innerRef} className="relative font-mono text-[1.35rem] leading-[2.6rem] tracking-wide transition-transform duration-150 md:text-[1.6rem] md:leading-[3rem]">
      {tokens.map((token) => {
        if (token.start > visibleEnd) return null;
        return (
          <span key={token.start} className="inline-block whitespace-pre">
            {Array.from(token.text).map((char, k) => {
              const i = token.start + k;
              const typed = session.typed[i];
              let cls = "text-slate-500";
              if (typed !== undefined) cls = typed === char ? "text-emerald-300 [text-shadow:0_0_10px_rgba(52,211,153,0.45)]" : char === " " ? "bg-rose-500/40 rounded-sm" : "text-rose-400 underline decoration-rose-400/80 decoration-2 underline-offset-4";
              return (
                <Fragment key={i}>
                  {i === caret && <span ref={caretRef} className={`relative -mr-[2px] inline-block h-[1.15em] w-[2px] translate-y-[0.18em] rounded bg-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.9)] ${active ? "" : "animate-pulse"}`} />}
                  {ghost === i && i !== caret && <span className="relative -mr-[2px] inline-block h-[1.15em] w-[2px] translate-y-[0.18em] rounded bg-fuchsia-400/70" title="Tốc độ mục tiêu" />}
                  <span className={cls}>{char}</span>
                </Fragment>
              );
            })}
          </span>
        );
      })}
      {caret >= session.target.length && <span ref={caretRef} className="inline-block h-[1.15em] w-[2px] translate-y-[0.18em] bg-cyan-300" />}
    </div>
  );
}

const formatClock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

type Finished = { stats: Stats; consistency: number; samples: Sample[]; missedKeys: Array<[string, number]>; level: Level | null; passed: boolean | null; newBest: boolean; label: string };

/* --------------------------------- Game --------------------------------- */

export function SpeedTypingGame({ userId, saved, maxHistory = 100, defaultLanguage = "vi" }: { userId: string; saved: string | null; maxHistory?: number; defaultLanguage?: Language }) {
  useEffect(() => store$.init(userId, saved), [userId, saved]);
  const storeRaw = useSyncExternalStore(store$.subscribe, store$.read, () => "");
  const store = useMemo(() => parseStore(storeRaw, maxHistory), [storeRaw, maxHistory]);

  // "Code" không có cấp độ: mở thẳng chế độ tự do 60 giây
  const initialMode: Mode = defaultLanguage === "code" ? { type: "free", limit: { kind: "time", seconds: 60 }, punctuation: false, numbers: false } : { type: "level", levelId: 1 };
  const [mode, setMode] = useState<Mode>(initialMode);
  const [language, setLanguage] = useState<Language>(defaultLanguage);
  const [session, setSession] = useState<Session>(() => createSession(buildText(initialMode, defaultLanguage, 1), languageFor(initialMode, defaultLanguage) === "vi" ? "word" : "char"));
  const [status, setStatus] = useState<"ready" | "running" | "finished">("ready");
  const [now, setNow] = useState(0);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [focused, setFocused] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const caretRef = useRef<HTMLSpanElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef(session);
  const finishRef = useRef<(s: Session, end: number) => void>(() => undefined);
  /** Đã kết thúc lượt chơi (chặn kết thúc 2 lần khi hết giờ đúng lúc gõ xong) */
  const doneRef = useRef(false);

  const level = levelOf(mode);
  const limit = timeLimit(mode);
  const stats = computeStats(session, status === "running" ? now : (session.startedAt ?? 0));
  const elapsed = status === "running" && session.startedAt !== null ? (now - session.startedAt) / 1000 : 0;
  const ghost = level && status === "running" ? pacePosition(level.targetWpm, elapsed) : null;
  const progress = limit ? Math.min(1, elapsed / limit) : session.target.length ? session.typed.length / session.target.length : 0;
  const remaining = limit ? Math.max(0, limit - elapsed) : elapsed;

  useEffect(() => {
    sessionRef.current = session;
  });

  // Cuộn khung chữ để dòng đang gõ luôn ở dòng thứ 2 (chỉnh trực tiếp DOM, không setState).
  useLayoutEffect(() => {
    const caret = caretRef.current;
    const inner = innerRef.current;
    if (!caret || !inner) return;
    const line = parseFloat(getComputedStyle(inner).lineHeight) || 44;
    inner.style.transform = `translateY(${-Math.max(0, caret.offsetTop - line)}px)`;
  });

  const restart = (nextMode: Mode = mode, nextLanguage: Language = language) => {
    setMode(nextMode);
    setLanguage(nextLanguage);
    // Tiếng Việt chốt lỗi theo từ (cho phép bộ gõ thêm dấu ở cuối từ), English/Code chốt theo ký tự.
    setSession(createSession(buildText(nextMode, nextLanguage, Math.floor(Math.random() * 2 ** 31)), languageFor(nextMode, nextLanguage) === "vi" ? "word" : "char"));
    setStatus("ready");
    setFinished(null);
    setNow(0);
    doneRef.current = false;
    if (inputRef.current) inputRef.current.value = "";
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const finish = (current: Session, endTime: number) => {
    if (doneRef.current) return;
    doneRef.current = true;
    const end = limit && current.startedAt !== null ? Math.min(endTime, current.startedAt + limit * 1000) : endTime;
    const final = recordSample(finalize(current), end);
    const result = computeStats(final, end);
    setSession(final);
    setStatus("finished");
    if (inputRef.current) inputRef.current.blur();

    const key = modeKey(mode, language);
    const ok = level ? passed(level, result.wpm, result.accuracy) : null;
    const meaningful = result.typed >= 5 && result.seconds >= 3;
    const previousBest = store.best[key];
    const newBest = meaningful && (!previousBest || result.wpm > previousBest.wpm);
    if (meaningful) {
      const record: Result = {
        id: `${Date.now()}`,
        date: new Date().toISOString(),
        modeKey: key,
        label: modeLabel(mode, language),
        wpm: Math.round(result.wpm),
        raw: Math.round(result.raw),
        cpm: Math.round(result.cpm),
        accuracy: Math.round(result.accuracy * 10) / 10,
        consistency: Math.round(consistency(final.samples)),
        errors: result.errors,
        seconds: Math.round(result.seconds),
        levelId: level?.id,
        passed: ok ?? undefined,
      };
      writeStore({
        unlocked: ok && level ? Math.max(store.unlocked, Math.min(LEVELS.length, level.id + 1)) : store.unlocked,
        best: newBest ? { ...store.best, [key]: record } : store.best,
        history: [record, ...store.history].slice(0, maxHistory),
      });
    }
    setFinished({
      stats: result,
      consistency: consistency(final.samples),
      samples: final.samples,
      missedKeys: Object.entries(final.missedKeys).sort((a, b) => b[1] - a[1]).slice(0, 8),
      level,
      passed: ok,
      newBest,
      label: modeLabel(mode, language),
    });
  };
  useEffect(() => {
    finishRef.current = finish;
  });

  // Đồng hồ khi đang gõ: cập nhật số liệu, ghi mẫu từng giây, hết giờ thì kết thúc.
  useEffect(() => {
    if (status !== "running") return;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      setSession((s) => recordSample(s, t));
      const current = sessionRef.current;
      if (limit && current.startedAt !== null && t - current.startedAt >= limit * 1000) finishRef.current(current, t);
    }, 100);
    return () => clearInterval(timer);
  }, [status, limit]);

  const onInput = (value: string) => {
    if (status === "finished") return;
    const t = Date.now();
    let next = updateTyped(session, value, t);
    // Chế độ tính giờ: gần hết chữ thì nối thêm.
    if (limit && next.target.length - next.typed.length < 80) {
      next = { ...next, target: `${next.target} ${buildText(mode, language, Math.floor(Math.random() * 2 ** 31))}` };
    }
    setSession(next);
    if (status === "ready" && next.startedAt) {
      setStatus("running");
      setNow(t);
    }
    if (next.complete && next.target.length > 0) finish(next, t);
  };

  // Phím tắt toàn trang: Tab / Esc = chơi lại, Enter ở màn kết quả = cấp tiếp theo hoặc chơi lại.
  const restartRef = useRef(restart);
  useEffect(() => {
    restartRef.current = restart;
  });
  const nextRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    nextRef.current = () => {
      if (finished?.passed && level && level.id < LEVELS.length) restart({ type: "level", levelId: level.id + 1 });
      else restart();
    };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Chỉ chiếm phím khi đang gõ hoặc ở màn kết quả, để Tab vẫn di chuyển được trong menu và các nút khác.
      const typing = document.activeElement === inputRef.current;
      if ((event.key === "Tab" || event.key === "Escape") && (typing || (doneRef.current && document.activeElement === document.body))) {
        event.preventDefault();
        restartRef.current();
      } else if (event.key === "Enter" && doneRef.current && document.activeElement !== inputRef.current) {
        const target = event.target as HTMLElement;
        if (target.closest("button, a, input, select, textarea")) return;
        event.preventDefault();
        nextRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const best = store.best[modeKey(mode, language)];
  const rank = speedRank(finished ? finished.stats.wpm : stats.wpm);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-cyan-600 dark:text-cyan-300">Luyện gõ phím</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-foreground">Luyện gõ phím tốc độ</h1>
          <p className="mt-1 text-sm text-muted-foreground">Đo WPM, CPM, độ chính xác; 8 cấp độ với tốc độ mục tiêu tăng dần. Gõ tiếng Việt bằng Unikey/EVKey (Telex hoặc VNI) như bình thường.</p>
        </div>
        {best && (
          <div className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm shadow-sm">
            <Trophy className="h-4 w-4 text-amber-500" />
            Kỷ lục chế độ này: <b className="tabular-nums">{best.wpm} WPM</b> · {best.accuracy}%
          </div>
        )}
      </div>

      {/* Chọn chế độ */}
      <section className="rounded-3xl border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border p-1">
            <button type="button" onClick={() => restart({ type: "level", levelId: level?.id ?? Math.min(store.unlocked, LEVELS.length) }, language === "code" ? "vi" : language)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${mode.type === "level" ? "bg-cyan-600 text-white" : "hover:bg-accent"}`}>
              <Target className="mr-1 inline h-4 w-4" />
              Cấp độ
            </button>
            <button type="button" onClick={() => restart({ type: "free", limit: { kind: "time", seconds: 60 }, punctuation: false, numbers: false })} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${mode.type === "free" ? "bg-cyan-600 text-white" : "hover:bg-accent"}`}>
              <Zap className="mr-1 inline h-4 w-4" />
              Luyện tự do
            </button>
          </div>
          <div className="flex rounded-xl border p-1">
            {LANGUAGES.filter((l) => mode.type === "free" || l.value !== "code").map((l) => (
              <button key={l.value} type="button" disabled={!!level?.fixedLanguage} onClick={() => restart(mode, l.value)} className={`rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-40 ${languageFor(mode, language) === l.value ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900" : "hover:bg-accent"}`}>
                {l.label}
              </button>
            ))}
          </div>
          {mode.type === "free" && (
            <>
              <div className="flex flex-wrap rounded-xl border p-1">
                {TIME_OPTIONS.map((s) => (
                  <button key={`t${s}`} type="button" onClick={() => restart({ ...mode, limit: { kind: "time", seconds: s } })} className={`rounded-lg px-2.5 py-1.5 text-sm ${mode.limit.kind === "time" && mode.limit.seconds === s ? "bg-cyan-600 text-white" : "hover:bg-accent"}`}>
                    {s}s
                  </button>
                ))}
                <span className="mx-1 w-px bg-border" />
                {WORD_OPTIONS.map((n) => (
                  <button key={`w${n}`} type="button" onClick={() => restart({ ...mode, limit: { kind: "words", count: n } })} className={`rounded-lg px-2.5 py-1.5 text-sm ${mode.limit.kind === "words" && mode.limit.count === n ? "bg-cyan-600 text-white" : "hover:bg-accent"}`}>
                    {n} từ
                  </button>
                ))}
              </div>
              {language !== "code" && (
                <div className="flex gap-3 text-sm">
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" className="accent-cyan-600" checked={mode.punctuation} onChange={(e) => restart({ ...mode, punctuation: e.target.checked })} />
                    Dấu câu
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" className="accent-cyan-600" checked={mode.numbers} onChange={(e) => restart({ ...mode, numbers: e.target.checked })} />
                    Số
                  </label>
                </div>
              )}
            </>
          )}
        </div>

        {mode.type === "level" && (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {LEVELS.map((l) => {
              const locked = l.id > store.unlocked;
              const record = store.best[modeKey({ type: "level", levelId: l.id }, language)];
              const done = record?.passed;
              return (
                <button
                  key={l.id}
                  type="button"
                  disabled={locked}
                  onClick={() => restart({ type: "level", levelId: l.id })}
                  title={locked ? `Qua cấp ${l.id - 1} để mở` : l.description}
                  className={`relative rounded-xl border p-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${level?.id === l.id ? "border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500" : "hover:bg-accent"}`}
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                    Cấp {l.id}
                    {locked ? <Lock className="h-3.5 w-3.5" /> : done ? <Trophy className="h-3.5 w-3.5 text-amber-500" /> : null}
                  </div>
                  <div className="truncate text-sm font-semibold">{l.name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {l.targetWpm} WPM · {l.seconds}s{record ? ` · ${record.wpm}` : ""}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Màn chơi */}
      <section
        className="relative mt-4 overflow-hidden rounded-3xl border border-slate-700/60 bg-[#0b1020] px-4 pb-6 pt-5 text-slate-100 shadow-xl md:px-8"
        style={{ backgroundImage: "radial-gradient(circle at 15% 10%, rgba(56,189,248,0.10), transparent 40%), radial-gradient(circle at 90% 0%, rgba(167,139,250,0.14), transparent 45%), radial-gradient(circle at 50% 110%, rgba(52,211,153,0.08), transparent 50%)" }}
        onClick={() => status !== "finished" && inputRef.current?.focus()}
      >
        <div className="flex items-center justify-center gap-3 font-mono text-xs uppercase tracking-[0.2em] text-slate-300 md:text-sm">
          <span>Tiến độ: {Math.round(progress * 100)}%</span>
          <span className="relative h-2 w-40 overflow-hidden rounded-full bg-slate-700/60 md:w-64">
            <span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-cyan-400 to-sky-500 shadow-[0_0_10px_rgba(56,189,248,0.8)]" style={{ width: `${progress * 100}%` }} />
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Timer className="h-3.5 w-3.5" />
            {formatClock(remaining)} {limit ? "còn lại" : "đã gõ"}
          </span>
        </div>

        {!finished ? (
          <>
            <div className="mt-4 flex flex-wrap items-end justify-center gap-6 md:gap-12">
              <Gauge value={stats.wpm} max={level ? Math.max(level.targetWpm * 1.5, 60) : 120} label="WPM" sublabel="Từ mỗi phút" color="#4ade80" />
              <div className="flex flex-col items-center gap-2">
                <Gauge value={stats.accuracy} max={100} label="Accuracy" sublabel="Độ chính xác" color="#38bdf8" size="md" suffix="%" />
              </div>
              <div className="grid grid-cols-2 gap-2 text-center font-mono text-xs uppercase tracking-wider text-slate-400 md:grid-cols-1">
                <div className="rounded-xl border border-slate-700/70 bg-slate-900/50 px-4 py-2">
                  CPM <div className="text-xl font-bold tabular-nums text-violet-300">{Math.round(stats.cpm)}</div>
                </div>
                <div className="rounded-xl border border-slate-700/70 bg-slate-900/50 px-4 py-2">
                  Lỗi <div className="text-xl font-bold tabular-nums text-rose-300">{stats.errors}</div>
                </div>
              </div>
            </div>

            {level && (
              <p className="mt-2 text-center text-xs text-slate-400">
                Mục tiêu cấp {level.id}: <b className="text-slate-200">{level.targetWpm} WPM</b> và độ chính xác ≥ <b className="text-slate-200">{level.minAccuracy}%</b> · vạch <span className="text-fuchsia-300">tím</span> là tốc độ mục tiêu, hãy gõ vượt lên trước nó.
              </p>
            )}

            <div className="relative mx-auto mt-4 max-w-4xl rounded-2xl border border-cyan-400/40 bg-slate-950/60 p-[1px] shadow-[0_0_24px_rgba(56,189,248,0.25),0_0_40px_rgba(167,139,250,0.15)]">
              <div className="rounded-2xl bg-gradient-to-br from-slate-900/90 to-slate-950/90 px-5 py-4 md:px-7">
                <div className="relative h-[7.8rem] overflow-hidden md:h-[9rem]">
                  <TypingText session={session} ghost={ghost} caretRef={caretRef} innerRef={innerRef} active={status === "running"} />
                </div>
              </div>
              {!focused && status !== "finished" && (
                <button type="button" onClick={() => inputRef.current?.focus()} className="absolute inset-0 flex items-center justify-center gap-2 rounded-2xl bg-slate-950/70 text-sm font-medium text-slate-200 backdrop-blur-[2px]">
                  <KeyboardIcon className="h-4 w-4" /> Bấm vào đây để bắt đầu gõ
                </button>
              )}
              <textarea
                ref={inputRef}
                aria-label="Ô gõ chữ"
                autoFocus
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className="absolute h-px w-px resize-none overflow-hidden opacity-0"
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onInput={(event) => onInput(event.currentTarget.value)}
                onPaste={(event) => event.preventDefault()}
                onDrop={(event) => event.preventDefault()}
                onSelect={(event) => {
                  const el = event.currentTarget;
                  if (el.selectionStart !== el.value.length) el.selectionStart = el.selectionEnd = el.value.length;
                }}
                onKeyDown={(event) => {
                  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown", "Enter"].includes(event.key)) event.preventDefault();
                  // Enter ở cuối bài = nộp bài (cần cho tiếng Việt: từ cuối có thể còn chờ dấu thanh).
                  if (event.key === "Enter" && session.typed.length >= session.target.length) onInput(`${event.currentTarget.value} `);
                }}
              />
            </div>

            <div className="mt-6">
              <VirtualKeyboard nextChar={session.target[session.typed.length]} />
            </div>
            <p className="mt-4 text-center text-xs text-slate-500">
              <kbd className="rounded border border-slate-600 px-1.5">Tab</kbd> hoặc <kbd className="rounded border border-slate-600 px-1.5">Esc</kbd> để làm bài mới · gõ hết bài bấm <kbd className="rounded border border-slate-600 px-1.5">Enter</kbd> hoặc dấu cách để nộp · không dán được chữ · lỗi đã sửa vẫn được tính vào độ chính xác
            </p>
          </>
        ) : (
          <ResultView finished={finished} rank={rank} onRetry={() => restart()} onNext={finished.passed && finished.level && finished.level.id < LEVELS.length ? () => restart({ type: "level", levelId: finished.level!.id + 1 }) : null} />
        )}
      </section>

      {store.history.length > 0 && (
        <section className="mt-4 rounded-3xl border bg-card p-4 shadow-sm">
          <h2 className="font-semibold">Lịch sử gần đây</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="py-1.5 pr-3">Thời gian</th>
                  <th className="pr-3">Chế độ</th>
                  <th className="pr-3 text-right">WPM</th>
                  <th className="pr-3 text-right">CPM</th>
                  <th className="pr-3 text-right">Chính xác</th>
                  <th className="pr-3 text-right">Đều tay</th>
                  <th className="text-right">Kết quả</th>
                </tr>
              </thead>
              <tbody>
                {store.history.slice(0, 10).map((h) => (
                  <tr key={h.id} className="border-t">
                    <td className="py-1.5 pr-3 text-muted-foreground">{new Date(h.date).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td className="pr-3">{h.label}</td>
                    <td className="pr-3 text-right font-semibold tabular-nums">{h.wpm}</td>
                    <td className="pr-3 text-right tabular-nums">{h.cpm}</td>
                    <td className="pr-3 text-right tabular-nums">{h.accuracy}%</td>
                    <td className="pr-3 text-right tabular-nums">{h.consistency}%</td>
                    <td className="text-right">{h.passed === undefined ? "—" : h.passed ? <span className="text-emerald-600">Qua cấp</span> : <span className="text-muted-foreground">Chưa đạt</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}

function ResultView({ finished, rank, onRetry, onNext }: { finished: Finished; rank: { name: string; color: string }; onRetry: () => void; onNext: (() => void) | null }) {
  const { stats, level } = finished;
  const cards = [
    { label: "WPM", value: Math.round(stats.wpm), color: "text-emerald-300" },
    { label: "Chính xác", value: `${stats.accuracy.toFixed(1)}%`, color: "text-sky-300" },
    { label: "CPM", value: Math.round(stats.cpm), color: "text-violet-300" },
    { label: "WPM thô", value: Math.round(stats.raw), color: "text-slate-200" },
    { label: "Đều tay", value: `${Math.round(finished.consistency)}%`, color: "text-amber-300" },
    { label: "Lỗi", value: stats.errors, color: "text-rose-300" },
    { label: "Ký tự đúng / gõ", value: `${stats.correct}/${stats.typed}`, color: "text-slate-200" },
    { label: "Thời gian", value: formatClock(stats.seconds), color: "text-slate-200" },
  ];
  return (
    <div className="mx-auto mt-5 max-w-4xl">
      <div className="text-center">
        <div className="text-xs uppercase tracking-[0.25em] text-slate-400">{finished.label}</div>
        <div className="mt-2 text-6xl font-bold tabular-nums text-emerald-300 [text-shadow:0_0_24px_rgba(74,222,128,0.6)]">
          {Math.round(stats.wpm)} <span className="text-2xl text-slate-400">WPM</span>
        </div>
        <div className={`mt-1 text-sm font-semibold ${rank.color}`}>Xếp hạng: {rank.name}</div>
        {finished.newBest && <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-300"><Trophy className="h-3.5 w-3.5" /> Kỷ lục mới!</div>}
        {level && (
          <div className={`mx-auto mt-3 max-w-md rounded-xl border px-4 py-2 text-sm ${finished.passed ? "border-emerald-400/50 bg-emerald-500/10 text-emerald-200" : "border-slate-600 bg-slate-800/40 text-slate-300"}`}>
            {finished.passed
              ? level.id < LEVELS.length
                ? `Đạt mục tiêu cấp ${level.id}! Đã mở cấp ${level.id + 1}.`
                : "Xuất sắc! Bạn đã chinh phục cấp cuối cùng."
              : `Cần ${level.targetWpm} WPM và độ chính xác ≥ ${level.minAccuracy}% để qua cấp (bạn đạt ${Math.round(stats.wpm)} WPM, ${stats.accuracy.toFixed(1)}%).`}
          </div>
        )}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-700/70 bg-slate-900/50 px-3 py-2 text-center">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">{card.label}</div>
            <div className={`text-2xl font-bold tabular-nums ${card.color}`}>{card.value}</div>
          </div>
        ))}
      </div>

      {finished.samples.length > 1 && (
        <div className="mt-5 h-56 rounded-xl border border-slate-700/70 bg-slate-900/40 p-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={finished.samples} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
              <XAxis dataKey="second" stroke="#64748b" fontSize={11} tickFormatter={(s) => `${s}s`} />
              <YAxis yAxisId="wpm" stroke="#64748b" fontSize={11} allowDecimals={false} />
              <YAxis yAxisId="err" orientation="right" hide domain={[0, "dataMax + 2"]} />
              <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} labelFormatter={(s) => `Giây ${s}`} />
              <Line yAxisId="wpm" type="monotone" dataKey="raw" name="WPM thô" stroke="#94a3b8" strokeDasharray="4 4" dot={false} strokeWidth={1.5} />
              <Line yAxisId="wpm" type="monotone" dataKey="wpm" name="WPM" stroke="#4ade80" dot={false} strokeWidth={2.5} />
              <Scatter yAxisId="err" dataKey={(s: Sample) => (s.errors > 0 ? s.errors : null)} name="Lỗi" fill="#fb7185" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {finished.missedKeys.length > 0 && (
        <div className="mt-4 text-center text-sm text-slate-300">
          Phím hay gõ sai:{" "}
          {finished.missedKeys.map(([key, count]) => (
            <span key={key} className="mx-0.5 inline-flex items-center gap-1 rounded-md border border-rose-400/40 bg-rose-500/10 px-2 py-0.5 font-mono text-rose-200">
              {key} <span className="text-xs text-rose-300/70">×{count}</span>
            </span>
          ))}
        </div>
      )}

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800/60 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:bg-slate-700/60">
          <RotateCcw className="h-4 w-4" /> Chơi lại (Tab)
        </button>
        {onNext && (
          <button type="button" onClick={onNext} className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.6)] hover:bg-cyan-400">
            Cấp tiếp theo (Enter) <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
