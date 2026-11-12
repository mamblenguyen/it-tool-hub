"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookA,
  CheckCircle2,
  ClipboardCheck,
  ClipboardPaste,
  Clock,
  Download,
  Eraser,
  Eye,
  EyeOff,
  HardDrive,
  Languages,
  Loader2,
  Play,
  Sparkles,
  Trash2,
  TriangleAlert,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { cn } from "@/core/utils";
import { downloadBlob, formatClock, mergeWav, splitForSpeech, timestampName } from "../audio";
import { removeVoice, storedVoices, synthesize } from "../piper";
import { prepareSpeech, type SpeechSegment } from "../lexicon";
import { useLexicon } from "../lexicon-store";
import { logVoiceUsage } from "../actions";
import { LexiconDialog } from "./lexicon-dialog";

const VOICES = [
  { id: "vi_VN-vais1000-medium", name: "VAIS1000", note: "Chất lượng cao · khuyên dùng", size: "~63MB", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  { id: "vi_VN-25hours_single-low", name: "25hours", note: "Đọc nhanh · chất lượng vừa", size: "~63MB", tone: "bg-blue-500/10 text-blue-700 dark:text-blue-300" },
  { id: "vi_VN-vivos-x_low", name: "Vivos", note: "Rất nhẹ · giọng máy hơn", size: "~28MB", tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
];
const EN_VOICES = [
  { id: "en_US-hfc_female-medium", name: "Tiếng Anh · Nữ (HFC)" },
  { id: "en_US-lessac-medium", name: "Tiếng Anh · Nữ (Lessac)" },
  { id: "en_US-hfc_male-medium", name: "Tiếng Anh · Nam (HFC)" },
  { id: "en_US-ryan-medium", name: "Tiếng Anh · Nam (Ryan)" },
];
const MAX_CHARS = 20_000;
const SAMPLE =
  "Xin chào! Đây là công cụ đọc văn bản tiếng Việt của công ty. Nhớ gửi email cho team và cập nhật KPI trên dashboard trước deadline nhé. Thank you for your support!";
const voiceName = (id: string) => [...VOICES, ...EN_VOICES].find((v) => v.id === id)?.name ?? id;
/** Vietnamese read-aloud speed ≈ 2.6 words per second */
const estimateSeconds = (text: string) => text.split(/\s+/).filter(Boolean).length / 2.6;

type Result = { id: number; url: string; blob: Blob; text: string; voice: string; createdAt: Date };
type Progress = { label: string; percent: number | null };

export function TtsPanel({ onCheck }: { onCheck?: (audio: Blob, originalText: string) => void }) {
  const [text, setText] = useState(SAMPLE);
  const [voice, setVoice] = useState(VOICES[0].id);
  const [phonetic, setPhonetic] = useState(true);
  const [english, setEnglish] = useState(false);
  const [enVoice, setEnVoice] = useState(EN_VOICES[0].id);
  const [showPreview, setShowPreview] = useState(false);
  const [dialog, setDialog] = useState<{ word?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [stored, setStored] = useState<string[]>([]);
  const [rate, setRate] = useState(1);
  const audioRef = useRef<HTMLAudioElement>(null);
  const seq = useRef(0);
  const { lexicon, custom } = useLexicon();

  const segments: SpeechSegment[] = useMemo(() => {
    const pieces = splitForSpeech(text.trim());
    if (!phonetic) return pieces.map((p) => ({ lang: "vi" as const, source: p, parts: [{ kind: "text" as const, text: p }], spoken: p }));
    return prepareSpeech(pieces, lexicon, { english });
  }, [text, lexicon, phonetic, english]);

  const stats = useMemo(() => {
    const parts = segments.flatMap((s) => (s.lang === "vi" ? s.parts : []));
    const unknown = [...new Set(parts.filter((p) => p.kind === "unknown").map((p) => p.text))];
    return {
      converted: parts.filter((p) => p.kind === "dict" || p.kind === "acronym").length,
      unknown,
      englishSentences: segments.filter((s) => s.lang === "en").length,
    };
  }, [segments]);

  const refreshStored = () =>
    storedVoices()
      .then(setStored)
      .catch(() => setStored([]));

  // voices already downloaded to this browser (Origin Private File System)
  useEffect(() => {
    void refreshStored();
  }, []);

  // free the audio object URLs when leaving the page
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate, results]);

  const onDownload = (label: string) => (p: { total: number; loaded: number }) => {
    if (p.total) setProgress({ label: `Đang tải ${label} về máy (chỉ lần đầu)`, percent: Math.round((p.loaded / p.total) * 100) });
  };

  const generate = async () => {
    const clean = text.trim();
    if (!clean || busy || !segments.length) return;
    setBusy(true);
    setError(null);
    try {
      const parts: Blob[] = [];
      for (const [i, seg] of segments.entries()) {
        const many = segments.length > 1;
        setProgress({ label: many ? `Đang đọc đoạn ${i + 1}/${segments.length}${seg.lang === "en" ? " (tiếng Anh)" : ""}` : "Đang tạo giọng đọc", percent: many ? Math.round((i / segments.length) * 100) : null });
        const id = seg.lang === "en" ? enVoice : voice;
        parts.push(await synthesize(seg.spoken, id, onDownload(seg.lang === "en" ? "giọng tiếng Anh" : "giọng đọc")));
      }
      const blob = await mergeWav(parts);
      const result: Result = { id: ++seq.current, url: URL.createObjectURL(blob), blob, text: clean, voice, createdAt: new Date() };
      urls.current.push(result.url);
      setResults((r) => {
        const next = [result, ...r];
        next.slice(10).forEach((old) => URL.revokeObjectURL(old.url)); // keep the last 10
        return next.slice(0, 10);
      });
      void refreshStored();
      void logVoiceUsage({ kind: "tts", engine: stats.englishSentences ? `${voice}+${enVoice}` : voice, characters: clean.length });
      setTimeout(() => audioRef.current?.play().catch(() => {}), 50);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProgress(null);
      setBusy(false);
    }
  };

  /** "Nghe thử" một cách đọc trong từ điển */
  const previewSay = async (say: string) => {
    try {
      const blob = await synthesize(say, voice, onDownload("giọng đọc"));
      setProgress(null);
      const url = URL.createObjectURL(blob);
      const a = new Audio(url);
      a.onended = () => URL.revokeObjectURL(url);
      await a.play();
    } catch (e) {
      setProgress(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const paste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) setText(clip.slice(0, MAX_CHARS));
    } catch {
      setError("Trình duyệt không cho đọc clipboard. Hãy dán bằng Ctrl+V vào ô văn bản.");
    }
  };

  const latest = results[0];
  const seconds = estimateSeconds(text);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <section className="rounded-2xl border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold">1. Chọn giọng đọc</h2>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Giọng đọc">
            {VOICES.map((v) => {
              const on = voice === v.id;
              const ready = stored.includes(v.id);
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={busy}
                  onClick={() => setVoice(v.id)}
                  className={cn(
                    "relative rounded-xl border p-3 text-left transition disabled:opacity-60",
                    on ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "hover:border-foreground/20 hover:bg-muted/40",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className={cn("grid size-8 place-items-center rounded-lg", v.tone)}>
                      <Volume2 className="size-4" />
                    </span>
                    <span className="font-medium">{v.name}</span>
                    {on && <CheckCircle2 className="ml-auto size-4 text-primary" />}
                  </span>
                  <span className="mt-2 block text-xs text-muted-foreground">{v.note}</span>
                  <span className="mt-1.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                    <HardDrive className="size-3" />
                    {ready ? <span className="font-medium text-emerald-600 dark:text-emerald-400">Đã tải về máy</span> : `Tải lần đầu ${v.size}`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 rounded-xl border bg-muted/30 p-3.5">
            <p className="flex items-center gap-2 text-sm font-medium"><Languages className="size-4 text-violet-600 dark:text-violet-400" /> Từ tiếng Anh trong văn bản</p>
            <div className="mt-2.5 space-y-2.5 text-sm">
              <Toggle checked={phonetic} onChange={setPhonetic} disabled={busy}>
                Phiên âm theo từ điển <span className="text-muted-foreground">— “email” đọc là “i meo”, “API” đọc là “ây pi ai”</span>
              </Toggle>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Toggle checked={english && phonetic} onChange={setEnglish} disabled={busy || !phonetic}>
                  Đọc <strong className="font-medium">câu hoàn toàn tiếng Anh</strong> bằng giọng tiếng Anh
                </Toggle>
                {english && phonetic && (
                  <Select value={enVoice} onChange={(e) => setEnVoice(e.target.value)} disabled={busy} className="h-8 w-auto" aria-label="Giọng tiếng Anh">
                    {EN_VOICES.map((v) => <option key={v.id} value={v.id}>{v.name}{stored.includes(v.id) ? " ✓" : " (~63MB)"}</option>)}
                  </Select>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <Button size="sm" variant="outline" onClick={() => setDialog({})}>
                  <BookA className="size-3.5" /> Từ điển phát âm{custom.length ? ` (${custom.length} từ của bạn)` : ""}
                </Button>
                <span className="text-xs text-muted-foreground">Từ lẻ chen giữa câu luôn đọc bằng giọng Việt để giọng không bị đổi liên tục.</span>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border bg-card shadow-xs">
          <div className="flex flex-wrap items-center gap-2 border-b px-5 py-3">
            <h2 className="mr-auto text-sm font-semibold">2. Nhập văn bản</h2>
            <Button size="sm" variant="ghost" onClick={paste} disabled={busy}><ClipboardPaste className="size-3.5" /> Dán</Button>
            <Button size="sm" variant="ghost" onClick={() => setText(SAMPLE)} disabled={busy}><Sparkles className="size-3.5" /> Mẫu</Button>
            <Button size="sm" variant="ghost" onClick={() => setText("")} disabled={busy || !text}><Eraser className="size-3.5" /> Xóa</Button>
          </div>
          <textarea
            id="tts-text"
            aria-label="Văn bản cần đọc"
            rows={10}
            value={text}
            maxLength={MAX_CHARS}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") void generate();
            }}
            placeholder="Nhập hoặc dán văn bản tiếng Việt..."
            className="block w-full resize-y bg-transparent px-5 py-4 text-[15px] leading-7 outline-none placeholder:text-muted-foreground"
          />

          {phonetic && text.trim() && (
            <div className="border-t px-5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {stats.converted > 0 && <span className="text-emerald-700 dark:text-emerald-400">{stats.converted} từ được phiên âm</span>}
                {stats.englishSentences > 0 && <span className="text-violet-700 dark:text-violet-300">{stats.englishSentences} câu đọc bằng giọng Anh</span>}
                {stats.unknown.length > 0 && (
                  <span className="flex flex-wrap items-center gap-1 text-amber-700 dark:text-amber-300">
                    <TriangleAlert className="size-3.5" /> {stats.unknown.length} từ chưa có trong từ điển (có thể đọc sai):
                    {stats.unknown.slice(0, 6).map((w) => (
                      <button key={w} type="button" title="Thêm cách đọc" onClick={() => setDialog({ word: w })} className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 hover:bg-amber-500/20">
                        {w} +
                      </button>
                    ))}
                    {stats.unknown.length > 6 && <span>…</span>}
                  </span>
                )}
                <button type="button" onClick={() => setShowPreview((s) => !s)} className="ml-auto inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
                  {showPreview ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} {showPreview ? "Ẩn" : "Xem trước"} cách đọc
                </button>
              </div>
              {showPreview && <SpeechPreview segments={segments} onUnknown={(w) => setDialog({ word: w })} />}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t bg-muted/30 px-5 py-3 text-xs text-muted-foreground">
            <span>{text.length.toLocaleString("vi-VN")}/{MAX_CHARS.toLocaleString("vi-VN")} ký tự</span>
            {text.trim() && <span className="flex items-center gap-1"><Clock className="size-3.5" /> khoảng {formatClock(seconds)}</span>}
            <span className="hidden sm:inline">Ctrl + Enter để tạo</span>
            <Button onClick={generate} disabled={busy || !text.trim()} className="ml-auto">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Volume2 className="size-4" />} {busy ? "Đang tạo..." : "Tạo giọng đọc"}
            </Button>
          </div>
        </section>

        {progress && (
          <div role="status" className="rounded-xl border bg-card p-4 text-sm shadow-xs">
            <p className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin text-primary" /> {progress.label}
              {progress.percent !== null && <span className="ml-auto font-mono text-xs text-muted-foreground">{progress.percent}%</span>}
            </p>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted">
              {progress.percent === null ? (
                <div className="h-full w-1/3 animate-pulse rounded-full bg-primary/60" />
              ) : (
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress.percent}%` }} />
              )}
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="flex gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div className="min-w-0">
              <p className="font-medium text-destructive">Không tạo được giọng đọc</p>
              <p className="mt-1 break-words text-muted-foreground">{error}</p>
              <p className="mt-1 text-xs text-muted-foreground">Lần đầu dùng cần mạng để tải mô hình. Nếu vẫn lỗi, hãy thử Chrome/Edge bản mới hoặc tải lại trang.</p>
            </div>
          </div>
        )}

        {latest && (
          <section className="rounded-2xl border bg-gradient-to-br from-emerald-500/5 to-teal-500/5 p-5 shadow-xs">
            <div className="flex items-center gap-2 text-sm">
              <span className="grid size-8 place-items-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"><Play className="size-4" /></span>
              <span className="font-semibold">Kết quả mới nhất</span>
              <span className="text-muted-foreground">· {voiceName(latest.voice)}</span>
            </div>
            <audio ref={audioRef} src={latest.url} controls className="mt-3 w-full" />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => downloadBlob(latest.blob, timestampName("giong-doc", "wav"))}><Download className="size-3.5" /> Tải file WAV</Button>
              {onCheck && (
                <Button size="sm" variant="ghost" title="Chuyển âm thanh này thành văn bản rồi so với văn bản gốc" onClick={() => onCheck(latest.blob, latest.text)}>
                  <ClipboardCheck className="size-3.5" /> Kiểm tra bằng nhận dạng
                </Button>
              )}
              <span className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
                Tốc độ nghe
                <Select value={String(rate)} onChange={(e) => setRate(Number(e.target.value))} className="h-8 w-24">
                  {[0.75, 1, 1.25, 1.5, 2].map((r) => <option key={r} value={r}>{r}×</option>)}
                </Select>
              </span>
            </div>
          </section>
        )}
      </div>

      <aside className="space-y-4">
        <section className="rounded-2xl border bg-card p-4 shadow-xs">
          <h2 className="font-semibold">Lịch sử trong phiên</h2>
          <p className="text-xs text-muted-foreground">Không lưu lên máy chủ; đóng trang là mất — hãy tải về nếu cần.</p>
          <ul className="mt-3 space-y-2">
            {results.map((r) => (
              <li key={r.id} className="rounded-lg border p-2.5 text-sm transition hover:bg-muted/40">
                <p className="line-clamp-2">{r.text}</p>
                <div className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <span>{r.createdAt.toLocaleTimeString("vi-VN")} · {voiceName(r.voice)}</span>
                  <button type="button" className="ml-auto inline-flex items-center gap-1 hover:text-foreground" onClick={() => new Audio(r.url).play()}><Play className="size-3" /> Nghe</button>
                  <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => downloadBlob(r.blob, timestampName("giong-doc", "wav"))}><Download className="size-3" /> WAV</button>
                </div>
              </li>
            ))}
            {results.length === 0 && <li className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Chưa có kết quả.</li>}
          </ul>
        </section>
        <section className="rounded-2xl border bg-card p-4 text-sm shadow-xs">
          <h2 className="font-semibold">Giọng đã tải về máy</h2>
          <p className="text-xs text-muted-foreground">Lần đầu dùng một giọng, trình duyệt tải mô hình về và giữ lại cho các lần sau.</p>
          <ul className="mt-2 space-y-1.5">
            {stored.map((id) => (
              <li key={id} className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2 py-1.5">
                <span className="flex items-center gap-1.5"><CheckCircle2 className="size-3.5 text-emerald-600" /> {voiceName(id)}</span>
                <button
                  type="button"
                  aria-label={`Xóa ${voiceName(id)}`}
                  title="Xóa khỏi máy"
                  className="text-muted-foreground hover:text-destructive"
                  onClick={async () => {
                    await removeVoice(id);
                    void refreshStored();
                  }}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
            {stored.length === 0 && <li className="text-xs text-muted-foreground">Chưa có.</li>}
          </ul>
        </section>
      </aside>

      {dialog && <LexiconDialog initialWord={dialog.word} onClose={() => setDialog(null)} onPreview={previewSay} />}
    </div>
  );
}

function Toggle({ checked, onChange, disabled, children }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5", disabled && "cursor-not-allowed opacity-60")}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn("relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition", checked ? "bg-primary" : "bg-input")}
      >
        <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-all", checked ? "left-[18px]" : "left-0.5")} />
      </button>
      <span>{children}</span>
    </label>
  );
}

/** Văn bản sau khi phiên âm: từ đã đổi (xanh), chữ viết tắt (xanh dương), từ lạ (vàng, bấm để thêm), câu tiếng Anh (tím). */
function SpeechPreview({ segments, onUnknown }: { segments: SpeechSegment[]; onUnknown: (word: string) => void }) {
  return (
    <div className="mt-2.5 space-y-1.5 rounded-lg border bg-background p-3 text-sm leading-7">
      {segments.map((s, i) =>
        s.lang === "en" ? (
          <p key={i} className="rounded-md bg-violet-500/10 px-2 text-violet-900 dark:text-violet-200">
            <span className="mr-1.5 rounded bg-violet-500/20 px-1 text-[10px] font-semibold">EN</span>
            {s.source}
          </p>
        ) : (
          <p key={i}>
            {s.parts.map((p, j) => {
              if (p.kind === "dict" || p.kind === "acronym")
                return (
                  <span
                    key={j}
                    title={`${p.text} → ${p.say}${p.kind === "dict" && p.custom ? " (từ điển của bạn)" : ""}`}
                    className={cn("rounded px-1", p.kind === "acronym" ? "bg-blue-500/10 text-blue-800 dark:text-blue-200" : "bg-emerald-500/10 text-emerald-800 dark:text-emerald-200")}
                  >
                    {p.say}
                  </span>
                );
              if (p.kind === "unknown")
                return (
                  <button key={j} type="button" title="Chưa có trong từ điển — bấm để thêm cách đọc" onClick={() => onUnknown(p.text)} className="rounded bg-amber-500/15 px-1 text-amber-900 underline decoration-dotted dark:text-amber-200">
                    {p.text}
                  </button>
                );
              return <span key={j}>{p.text}</span>;
            })}
          </p>
        ),
      )}
      <p className="flex flex-wrap gap-3 border-t pt-2 text-[11px] text-muted-foreground">
        <span><span className="rounded bg-emerald-500/15 px-1">xanh lá</span> đã phiên âm</span>
        <span><span className="rounded bg-blue-500/15 px-1">xanh dương</span> đánh vần chữ viết tắt</span>
        <span><span className="rounded bg-amber-500/20 px-1">vàng</span> chưa có trong từ điển</span>
        <span><span className="rounded bg-violet-500/15 px-1">tím</span> đọc bằng giọng Anh</span>
      </p>
    </div>
  );
}
