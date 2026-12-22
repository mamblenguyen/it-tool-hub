"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDuration, POMODORO, pomodoroPhase } from "./timer";
import { card, Field, Note, num, Tabs } from "./ui";

/** Ba tiếng bíp bằng Web Audio; trình duyệt không cho phát thì thôi. */
function beep(ctx: AudioContext | null) {
  if (!ctx) return;
  for (let i = 0; i < 3; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.2;
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + i * 0.4);
    osc.stop(ctx.currentTime + i * 0.4 + 0.25);
  }
}

/** Đồng hồ tính theo mốc thời gian thật nên không trôi khi tab chạy nền. */
function useClock() {
  const [state, setState] = useState<{ since: number | null; banked: number }>({ since: null, banked: 0 });
  const [now, setNow] = useState(0);
  const running = state.since !== null;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [running]);
  return {
    running,
    elapsed: state.banked + (state.since === null ? 0 : Math.max(0, now - state.since)),
    start: () => {
      const t = Date.now();
      setNow(t);
      setState((s) => ({ ...s, since: t }));
    },
    pause: () => setState((s) => ({ since: null, banked: s.banked + (s.since === null ? 0 : Date.now() - s.since) })),
    reset: () => setState({ since: null, banked: 0 }),
  };
}

export function TimerTool() {
  const [tab, setTab] = useState<"countdown" | "stopwatch" | "pomodoro">("countdown");
  const [minutes, setMinutes] = useState("5");
  const [laps, setLaps] = useState<number[]>([]);
  const audio = useRef<AudioContext | null>(null);
  const countdown = useClock();
  const stopwatch = useClock();
  const pomodoro = useClock();

  const total = Math.round((num(minutes) || 0) * 60_000);
  const valid = total > 0 && total <= 24 * 3_600_000;
  const left = Math.max(0, total - countdown.elapsed);
  const done = valid && countdown.elapsed >= total;
  const phase = pomodoroPhase(pomodoro.elapsed);
  const shown = tab === "countdown" ? left : tab === "stopwatch" ? stopwatch.elapsed : phase.left;
  const clock = tab === "countdown" ? countdown : tab === "stopwatch" ? stopwatch : pomodoro;

  useEffect(() => {
    if (done && countdown.running) {
      countdown.pause();
      beep(audio.current);
    }
  }, [done, countdown]);

  // chuyển giữa làm và nghỉ thì bíp
  const lastPhase = useRef(0);
  useEffect(() => {
    if (phase.index !== lastPhase.current) {
      if (phase.index > lastPhase.current) beep(audio.current);
      lastPhase.current = phase.index;
    }
  }, [phase.index]);

  // thấy giờ còn lại ngay trên tab trình duyệt
  const title = clock.running ? formatDuration(shown) : "";
  useEffect(() => {
    if (!title) return;
    const before = document.title;
    document.title = `${title} · ${before}`;
    return () => {
      document.title = before;
    };
  }, [title]);

  const start = () => {
    // trình duyệt chỉ cho phát tiếng sau khi người dùng bấm
    audio.current ??= typeof AudioContext === "undefined" ? null : new AudioContext();
    if (tab === "countdown" && done) countdown.reset();
    clock.start();
  };

  return (
    <div className="space-y-4">
      <Tabs value={tab} onChange={setTab} items={[{ id: "countdown", label: "Đếm ngược" }, { id: "stopwatch", label: "Bấm giờ" }, { id: "pomodoro", label: "Pomodoro" }]} />
      <section className={`${card} space-y-4 text-center`}>
        {tab === "countdown" && (
          <div className="mx-auto max-w-xs space-y-2 text-left">
            <Field
              id="minutes"
              label="Số phút"
              value={minutes}
              onChange={(v) => {
                setMinutes(v);
                countdown.reset();
              }}
              suffix="phút"
            />
            <div className="flex flex-wrap gap-1">
              {[1, 3, 5, 10, 15, 30].map((m) => (
                <Button key={m} type="button" variant="outline" size="sm" onClick={() => { setMinutes(String(m)); countdown.reset(); }}>{m}′</Button>
              ))}
            </div>
          </div>
        )}
        {tab === "pomodoro" && <p className="text-lg font-semibold">{phase.label}, phiên {phase.round}</p>}
        <p role="timer" className="font-mono text-6xl font-bold tabular-nums md:text-7xl">{formatDuration(shown, tab === "stopwatch")}</p>
        {tab === "countdown" && done && <p role="alert" className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">Hết giờ!</p>}
        <div className="flex flex-wrap justify-center gap-2">
          {clock.running ? (
            <Button type="button" onClick={clock.pause}>Tạm dừng</Button>
          ) : (
            <Button type="button" onClick={start} disabled={tab === "countdown" && !valid}>{clock.elapsed > 0 && !(tab === "countdown" && done) ? "Tiếp tục" : "Bắt đầu"}</Button>
          )}
          {tab === "stopwatch" && stopwatch.running && <Button type="button" variant="outline" onClick={() => setLaps((l) => [stopwatch.elapsed, ...l])}>Ghi vòng</Button>}
          <Button type="button" variant="outline" onClick={() => { clock.reset(); if (tab === "stopwatch") setLaps([]); }}>Đặt lại</Button>
        </div>
        {tab === "stopwatch" && laps.length > 0 && (
          <ul className="mx-auto max-w-xs text-sm">
            {laps.map((t, i) => (
              <li key={laps.length - i} className="flex justify-between border-t py-1 tabular-nums">
                <span>Vòng {laps.length - i}</span>
                <span>+{formatDuration(t - (laps[i + 1] ?? 0), true)}</span>
                <span className="text-muted-foreground">{formatDuration(t, true)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {tab === "pomodoro" && <Note>Làm {POMODORO.work} phút, nghỉ {POMODORO.short} phút; sau {POMODORO.rounds} phiên nghỉ dài {POMODORO.long} phút.</Note>}
      <Note>Đồng hồ dừng khi bạn đóng hoặc tải lại trang.</Note>
    </div>
  );
}
