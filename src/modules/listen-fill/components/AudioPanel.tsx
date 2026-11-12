"use client";

/**
 * Bộ phát âm thanh của một câu hỏi.
 * Thứ tự ưu tiên: MP3 hợp lệ → giọng đọc của trình duyệt (nếu bài cho phép) → thông báo không phát được.
 * MP3 chỉ được tải khi mở câu hỏi (preload="metadata"), không tải trước cả thư viện.
 */
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { AlertTriangle, Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import { getAudio } from "../services/drafts";
import { estimateDuration } from "../services/catalog";
import type { Lesson, Question } from "../types/lesson";
import { pickVoice, speechSupported, useVoices, voicesFor } from "../hooks/useVoices";

export const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

export type AudioController = { toggle: () => void; replay: () => void };

type Props = {
  lesson: Lesson;
  question: Question;
  speed: number;
  onSpeedChange: (speed: number) => void;
  voiceName?: string;
  onVoiceChange: (name: string) => void;
  autoPlay: boolean;
  onListen: () => void;
  controllerRef: MutableRefObject<AudioController | null>;
};

const fmt = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "--:--");

export function AudioPanel({ lesson, question, speed, onSpeedChange, voiceName, onVoiceChange, autoPlay, onListen, controllerRef }: Props) {
  const voices = useVoices();
  const ttsAllowed = lesson.audio.mode !== "mp3" || lesson.audio.ttsEnabled;
  const wantsMp3 = lesson.audio.mode !== "tts" && !!lesson.audio.src;
  const [mp3Failed, setMp3Failed] = useState(false);
  const [mp3Url, setMp3Url] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "playing" | "paused">("idle");
  const [current, setCurrent] = useState(0);
  const [mediaDuration, setMediaDuration] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const ttsStarted = useRef(0);
  const autoPlayed = useRef(false);

  const source: "mp3" | "tts" | "none" = wantsMp3 && !mp3Failed ? "mp3" : ttsAllowed && speechSupported() ? "tts" : "none";
  const languageVoices = voicesFor(voices, lesson.locale);
  const voice = pickVoice(voices, lesson.locale, voiceName ?? lesson.audio.ttsVoice);
  const segStart = question.audioStart ?? 0;
  const segEnd = question.audioEnd;
  const ttsRate = (lesson.audio.ttsRate ?? 1) * speed;
  const ttsDuration = estimateDuration(question.text, lesson.language) / ttsRate;
  const duration = source === "mp3" ? (segEnd ?? mediaDuration ?? NaN) - segStart : ttsDuration;

  // Đường dẫn MP3: file công khai, hoặc file nháp trong IndexedDB ("idb:<key>").
  useEffect(() => {
    if (!wantsMp3 || !lesson.audio.src) return;
    let url: string | null = null;
    let cancelled = false;
    (async () => {
      const src = lesson.audio.src!;
      if (src.startsWith("idb:")) {
        const stored = await getAudio(src.slice(4));
        if (cancelled) return;
        if (!stored) return setMp3Failed(true);
        url = URL.createObjectURL(stored.blob);
        setMp3Url(url);
      } else setMp3Url(src);
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [wantsMp3, lesson.audio.src]);

  // Tạo thẻ audio khi đã có đường dẫn.
  useEffect(() => {
    if (source !== "mp3" || !mp3Url) return;
    const audio = new Audio();
    audio.preload = "metadata";
    audio.src = mp3Url;
    audio.onloadedmetadata = () => setMediaDuration(audio.duration);
    audio.onerror = () => setMp3Failed(true);
    audio.ontimeupdate = () => {
      setCurrent(Math.max(0, audio.currentTime - segStart));
      if (segEnd !== undefined && audio.currentTime >= segEnd) {
        audio.pause();
        audio.currentTime = segStart;
        setCurrent(0);
        setState("idle");
      }
    };
    audio.onended = () => {
      setState("idle");
      setCurrent(0);
    };
    audioRef.current = audio;
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      audioRef.current = null;
    };
  }, [source, mp3Url, segStart, segEnd]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed, source]);

  // Dừng mọi âm thanh khi rời câu hỏi.
  useEffect(
    () => () => {
      if (speechSupported()) window.speechSynthesis.cancel();
      if (ttsTimer.current) clearInterval(ttsTimer.current);
    },
    [],
  );

  const stopTtsTimer = () => {
    if (ttsTimer.current) clearInterval(ttsTimer.current);
    ttsTimer.current = null;
  };

  const speak = () => {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(question.text);
    utterance.lang = voice?.lang ?? lesson.locale;
    if (voice) utterance.voice = voice;
    utterance.rate = Math.min(2, Math.max(0.5, ttsRate));
    utterance.pitch = lesson.audio.ttsPitch ?? 1;
    utterance.onend = () => {
      stopTtsTimer();
      setState("idle");
      setCurrent(0);
    };
    utterance.onerror = (event) => {
      stopTtsTimer();
      setState("idle");
      if (event.error !== "interrupted" && event.error !== "canceled") setCurrent(0);
    };
    ttsStarted.current = Date.now();
    stopTtsTimer();
    ttsTimer.current = setInterval(() => setCurrent(Math.min(ttsDuration, (Date.now() - ttsStarted.current) / 1000)), 200);
    synth.speak(utterance);
    setState("playing");
  };

  const play = (fromStart: boolean) => {
    if (source === "mp3" && audioRef.current) {
      const audio = audioRef.current;
      if (fromStart || audio.currentTime < segStart || (segEnd !== undefined && audio.currentTime >= segEnd)) audio.currentTime = segStart;
      if (fromStart || state === "idle") onListen();
      audio.play().then(
        () => setState("playing"),
        () => setMp3Failed(true),
      );
    } else if (source === "tts") {
      if (state === "paused" && !fromStart) {
        window.speechSynthesis.resume();
        ttsStarted.current = Date.now() - current * 1000;
        ttsTimer.current = setInterval(() => setCurrent(Math.min(ttsDuration, (Date.now() - ttsStarted.current) / 1000)), 200);
        setState("playing");
        return;
      }
      onListen();
      speak();
    }
  };

  const pause = () => {
    if (source === "mp3") audioRef.current?.pause();
    else if (source === "tts") {
      window.speechSynthesis.pause();
      stopTtsTimer();
    }
    setState("paused");
  };

  const toggle = () => (state === "playing" ? pause() : play(false));
  const replay = () => play(true);

  useEffect(() => {
    controllerRef.current = { toggle, replay };
  });

  // Tự phát khi sang câu mới (chỉ khi người chơi đã thao tác — trình duyệt chặn tự phát lúc mới mở trang).
  useEffect(() => {
    if (!autoPlay || autoPlayed.current || source === "none") return;
    if (source === "mp3" && !mediaDuration) return;
    if (source === "tts" && voices.length === 0) return;
    autoPlayed.current = true;
    const t = setTimeout(() => controllerRef.current?.replay(), 250);
    return () => clearTimeout(t);
  }, [autoPlay, source, mediaDuration, voices.length, controllerRef]);

  const seek = (seconds: number) => {
    if (source !== "mp3" || !audioRef.current) return;
    audioRef.current.currentTime = segStart + seconds;
    setCurrent(seconds);
  };

  const progress = duration > 0 ? Math.min(1, current / duration) : 0;

  if (source === "none") {
    return (
      <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-semibold">Không phát được âm thanh cho câu này</p>
          <p className="mt-1">
            {wantsMp3 ? "File MP3 không tải được" : "Bài không có file MP3"}
            {ttsAllowed ? " và trình duyệt này không hỗ trợ giọng đọc (Speech Synthesis). Hãy thử Chrome, Edge hoặc Safari bản mới." : ", và bài không cho phép dùng giọng đọc trình duyệt."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border bg-muted/30 p-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={state === "playing" ? "Tạm dừng" : "Phát"}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white shadow-lg shadow-violet-600/30 transition hover:bg-violet-500 active:scale-95"
        >
          {state === "playing" ? <Pause className="h-6 w-6" /> : <Play className="ml-0.5 h-6 w-6" />}
        </button>
        <div className="min-w-0 flex-1">
          <input
            type="range"
            min={0}
            max={Number.isFinite(duration) ? duration : 0}
            step={0.1}
            value={Math.min(current, Number.isFinite(duration) ? duration : 0)}
            onChange={(event) => seek(Number(event.target.value))}
            disabled={source !== "mp3"}
            aria-label="Tiến trình âm thanh"
            className="w-full accent-violet-600 disabled:opacity-80"
            style={{ background: "transparent" }}
          />
          <div className="mt-0.5 flex items-center justify-between text-xs tabular-nums text-muted-foreground">
            <span>{fmt(current)}</span>
            <span className="h-1 flex-1" aria-hidden style={{ visibility: "hidden" }}>{progress}</span>
            <span>
              {source === "tts" ? "≈ " : ""}
              {fmt(duration)}
            </span>
          </div>
        </div>
        <button type="button" onClick={replay} title="Nghe lại từ đầu (R)" aria-label="Nghe lại từ đầu" className="rounded-xl border bg-background p-2.5 hover:bg-accent">
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <div className="flex rounded-lg border bg-background p-0.5" role="group" aria-label="Tốc độ phát">
          {SPEEDS.map((s) => (
            <button key={s} type="button" onClick={() => onSpeedChange(s)} className={`rounded-md px-2 py-1 font-medium tabular-nums ${speed === s ? "bg-violet-600 text-white" : "hover:bg-accent"}`}>
              {s}x
            </button>
          ))}
        </div>
        <span className="inline-flex items-center gap-1 rounded-lg bg-background px-2 py-1 text-muted-foreground">
          <Volume2 className="h-3.5 w-3.5" />
          {source === "mp3" ? "File MP3" : `Giọng đọc trình duyệt${voice ? ` · ${voice.name}` : ""}`}
        </span>
        {source === "tts" && languageVoices.length > 1 && (
          <select value={voice?.name ?? ""} onChange={(event) => onVoiceChange(event.target.value)} aria-label="Chọn giọng đọc" className="max-w-[14rem] rounded-lg border bg-background px-2 py-1">
            {languageVoices.map((v) => (
              <option key={v.voiceURI} value={v.name}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        )}
      </div>

      {wantsMp3 && mp3Failed && source === "tts" && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Không tải được file MP3 — đang dùng giọng đọc của trình duyệt thay thế.</p>}
      {source === "tts" && voices.length > 0 && !voice && (
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Máy này chưa có giọng đọc {lesson.locale}; trình duyệt sẽ đọc bằng giọng mặc định nên phát âm có thể không chuẩn. Hãy cài thêm giọng đọc ngôn ngữ này trong cài đặt hệ điều hành.</p>
      )}
      {source === "tts" && voices.length === 0 && <p className="mt-2 text-xs text-muted-foreground">Đang tải danh sách giọng đọc của trình duyệt…</p>}
    </div>
  );
}
