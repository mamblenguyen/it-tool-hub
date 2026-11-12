"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { BookA, ClipboardCheck, Copy, Cpu, Download, FileAudio, Languages, Loader2, Mic, RotateCcw, Square, Wand2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/form";
import { decodeToMono16k, downloadBlob, formatClock, timestampName, toSrt, type Segment } from "../audio";
import { correctTranscript, type Correction } from "../lexicon";
import { useLexicon } from "../lexicon-store";
import { logVoiceUsage } from "../actions";
import { DEFAULT_STT_MODEL, STT_MODELS, sttModel } from "../stt-models";
import { CompareView } from "./compare-view";
import { LexiconDialog } from "./lexicon-dialog";
import type { SttRequest, SttResponse } from "../stt.worker";

const LANGUAGES = [
  { id: "vietnamese", label: "Tiếng Việt" },
  { id: "english", label: "Tiếng Anh" },
];
const ACCEPT = "audio/*,video/mp4,video/webm,.mp3,.wav,.m4a,.flac,.ogg,.mp4,.webm";
const MAX_MB = 200;

/** Cho bảng Đọc văn bản gửi âm thanh vừa tạo sang để nhận dạng và đối chiếu với văn bản gốc */
export type SttHandle = { check(audio: Blob, originalText: string): void };

export function SttPanel({ ref, defaultLanguage }: { ref?: React.Ref<SttHandle>; defaultLanguage?: string }) {
  const worker = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, (r: SttResponse) => void>());
  const seq = useRef(0);
  const [model, setModel] = useState(DEFAULT_STT_MODEL);
  /** Văn bản gốc để đối chiếu (đo độ chính xác) */
  const [reference, setReference] = useState("");
  const [compareOpen, setCompareOpen] = useState(false);
  const [language, setLanguage] = useState(LANGUAGES.find((l) => l.id === defaultLanguage)?.id ?? LANGUAGES[0].id);
  const [device, setDevice] = useState<"webgpu" | "wasm" | null>(null);
  const [loadingModel, setLoadingModel] = useState(false);
  const [download, setDownload] = useState<Record<string, { loaded: number; total: number }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Kết quả đúng như Whisper trả về; phần hiển thị = kết quả này + sửa từ tiếng Anh theo từ điển */
  const [raw, setRaw] = useState<{ text: string; segments: Segment[]; language: string } | null>(null);
  /** Người dùng sửa tay trong ô kết quả (null = chưa sửa) */
  const [edited, setEdited] = useState<string | null>(null);
  const [fixEnglish, setFixEnglish] = useState(true);
  const [dialog, setDialog] = useState(false);
  const { lexicon } = useLexicon();
  const [source, setSource] = useState<{ name: string; seconds: number; url: string } | null>(null);
  const [recording, setRecording] = useState<{ rec: MediaRecorder; startedAt: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const readyModel = useRef<string | null>(null);

  const fixed = useMemo(() => {
    if (!raw) return { text: "", segments: [] as Segment[], corrections: [] as Correction[] };
    if (!fixEnglish || raw.language !== "vietnamese") return { ...raw, corrections: [] as Correction[] };
    const all = correctTranscript(raw.text, lexicon);
    return { text: all.text, segments: raw.segments.map((s) => ({ ...s, text: correctTranscript(s.text, lexicon).text })), corrections: all.corrections };
  }, [raw, fixEnglish, lexicon]);
  const text = edited ?? fixed.text;
  const segments = fixed.segments;

  useEffect(() => {
    const w = new Worker(new URL("../stt.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<SttResponse>) => {
      const msg = e.data;
      if (msg.type === "progress") setDownload((d) => ({ ...d, [msg.file]: { loaded: msg.loaded, total: msg.total } }));
      else if (msg.type === "ready") {
        setDevice(msg.device);
        pending.current.get(0)?.(msg);
      } else if (msg.type === "result" || (msg.type === "error" && msg.id !== undefined)) {
        pending.current.get(msg.id!)?.(msg);
        pending.current.delete(msg.id!);
      } else if (msg.type === "error") {
        pending.current.get(0)?.(msg);
      }
    };
    worker.current = w;
    return () => w.terminate();
  }, []);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setElapsed((Date.now() - recording.startedAt) / 1000), 250);
    return () => clearInterval(t);
  }, [recording]);

  const send = (req: SttRequest, id: number) =>
    new Promise<SttResponse>((resolve) => {
      pending.current.set(id, resolve);
      worker.current!.postMessage(req, req.type === "transcribe" ? [req.audio.buffer] : []);
    });

  const ensureModel = async () => {
    if (readyModel.current === model) return;
    setLoadingModel(true);
    setDownload({});
    const res = await send({ type: "load", model }, 0);
    pending.current.delete(0);
    setLoadingModel(false);
    if (res.type === "error") throw new Error(res.message);
    readyModel.current = model;
  };

  const transcribe = async (blob: Blob, name: string) => {
    setError(null);
    setRaw(null);
    setEdited(null);
    try {
      if (blob.size > MAX_MB * 1024 * 1024) throw new Error(`File lớn hơn ${MAX_MB}MB`);
      setBusy("Đang đọc file âm thanh...");
      const { samples, seconds } = await decodeToMono16k(blob);
      if (source?.url) URL.revokeObjectURL(source.url);
      setSource({ name, seconds, url: URL.createObjectURL(blob) });
      setBusy("Đang chuẩn bị mô hình nhận dạng...");
      await ensureModel();
      setBusy(`Đang nhận dạng ${formatClock(seconds)} âm thanh... (máy yếu có thể mất vài phút)`);
      const id = ++seq.current;
      const res = await send({ type: "transcribe", id, audio: samples, language }, id);
      if (res.type === "error") throw new Error(res.message);
      if (res.type === "result") {
        setRaw({ text: res.text, segments: res.chunks, language });
        void logVoiceUsage({ kind: "stt", engine: model, seconds: Math.round(seconds) });
      }
    } catch (e) {
      setError(`Không nhận dạng được: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
      setLoadingModel(false);
    }
  };

  useImperativeHandle(ref, () => ({
    check(audio, originalText) {
      setReference(originalText);
      setCompareOpen(true);
      void transcribe(audio, "Giọng đọc vừa tạo");
    },
  }));

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        void transcribe(new Blob(chunks, { type: rec.mimeType }), "Ghi âm");
      };
      rec.start();
      setElapsed(0);
      setRecording({ rec, startedAt: Date.now() });
    } catch {
      setError("Không truy cập được micro. Hãy cho phép trình duyệt dùng micro cho trang này.");
    }
  };

  const stopRecording = () => {
    recording?.rec.stop();
    setRecording(null);
  };

  const files = Object.values(download);
  const loaded = files.reduce((n, f) => n + f.loaded, 0);
  const total = files.reduce((n, f) => n + f.total, 0);
  const working = !!busy || !!recording;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="stt-model">Mô hình</Label>
            <Select id="stt-model" value={model} onChange={(e) => setModel(e.target.value)} disabled={working}>
              {STT_MODELS.filter((m) => language === "vietnamese" || !m.vietnameseOnly).map((m) => (
                <option key={m.id} value={m.id}>{m.name} — {m.note}</option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">Tải lần đầu: {sttModel(model).size}</p>
          </div>
          <div>
            <Label htmlFor="stt-lang">Ngôn ngữ</Label>
            <Select id="stt-lang" value={language} onChange={(e) => {
                setLanguage(e.target.value);
                // PhoWhisper chỉ nhận dạng tiếng Việt
                if (e.target.value !== "vietnamese" && sttModel(model).vietnameseOnly) setModel("onnx-community/whisper-small");
              }} disabled={working}>
              {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </Select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center text-sm transition hover:border-primary/50 hover:bg-muted/40 ${working ? "pointer-events-none opacity-50" : ""}`}>
            <FileAudio className="size-6 text-muted-foreground" />
            <span className="font-medium">Chọn file âm thanh / video</span>
            <span className="text-xs text-muted-foreground">MP3, WAV, M4A, FLAC, OGG, MP4, WEBM · tối đa {MAX_MB}MB</span>
            <input
              type="file"
              accept={ACCEPT}
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void transcribe(f, f.name);
                e.target.value = "";
              }}
            />
          </label>
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border p-6 text-center text-sm">
            {recording ? (
              <>
                <span className="flex items-center gap-2 font-medium text-destructive"><span className="size-2.5 animate-pulse rounded-full bg-destructive" /> Đang ghi âm {formatClock(elapsed)}</span>
                <Button variant="destructive" onClick={stopRecording}><Square className="size-4" /> Dừng và nhận dạng</Button>
              </>
            ) : (
              <>
                <Mic className="size-6 text-muted-foreground" />
                <Button variant="outline" onClick={startRecording} disabled={!!busy}>Ghi âm từ micro</Button>
              </>
            )}
          </div>
        </div>

        {(busy || loadingModel) && (
          <div role="status" className="rounded-lg bg-muted/50 p-3 text-sm">
            <p className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" /> {busy}</p>
            {loadingModel && total > 0 && (
              <>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.round((loaded / total) * 100)}%` }} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Tải mô hình (chỉ lần đầu): {(loaded / 1e6).toFixed(0)}/{(total / 1e6).toFixed(0)} MB</p>
              </>
            )}
          </div>
        )}
        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}

        {source && <audio src={source.url} controls className="w-full" />}

        <div className="rounded-xl border bg-muted/30 p-3.5 text-sm">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="flex items-center gap-2 font-medium"><Languages className="size-4 text-violet-600 dark:text-violet-400" /> Từ tiếng Anh khi nói tiếng Việt</span>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={fixEnglish} onChange={(e) => setFixEnglish(e.target.checked)} className="size-4" />
              Tự sửa theo từ điển <span className="text-muted-foreground">(“đét lai” → “deadline”)</span>
            </label>
            <Button size="sm" variant="outline" className="ml-auto" onClick={() => setDialog(true)}><BookA className="size-3.5" /> Từ điển phát âm</Button>
          </div>
          {raw && raw.language !== "vietnamese" && <p className="mt-2 text-xs text-muted-foreground">Chỉ áp dụng khi nhận dạng tiếng Việt.</p>}
          {raw && raw.language === "vietnamese" && fixEnglish && (
            fixed.corrections.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400"><Wand2 className="size-3.5" /> Đã sửa {fixed.corrections.reduce((n, c) => n + c.count, 0)} chỗ:</span>
                {fixed.corrections.map((c) => (
                  <span key={`${c.from}-${c.to}`} className="rounded-md border bg-background px-1.5 py-0.5">
                    <span className="text-muted-foreground line-through">{c.from}</span> → <span className="font-medium">{c.to}</span>{c.count > 1 ? ` ×${c.count}` : ""}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">Không có từ nào cần sửa. Nếu vẫn có từ tiếng Anh bị nghe sai, thêm nó vào từ điển kèm cụm “nhận dạng hay ra”.</p>
            )
          )}
          {raw && edited !== null && edited !== fixed.text && (
            <button type="button" onClick={() => setEdited(null)} className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <RotateCcw className="size-3.5" /> Bạn đã sửa tay — bỏ các sửa tay và áp dụng lại từ điển
            </button>
          )}
          {raw && fixed.corrections.length > 0 && (
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Xem bản gốc (chưa sửa)</summary>
              <p className="mt-1.5 whitespace-pre-wrap rounded-md border bg-background p-2 leading-6">{raw.text}</p>
            </details>
          )}
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <Label htmlFor="stt-text" className="mb-0">Kết quả (có thể sửa)</Label>
            <span className="text-xs text-muted-foreground">{text ? `${text.split(/\s+/).filter(Boolean).length} từ` : ""}</span>
          </div>
          <Textarea id="stt-text" rows={10} value={text} onChange={(e) => setEdited(e.target.value)} placeholder="Văn bản nhận dạng sẽ hiện ở đây." className="leading-7" />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={!text} onClick={() => navigator.clipboard.writeText(text)}><Copy className="size-3.5" /> Sao chép</Button>
            <Button size="sm" variant="outline" disabled={!text} onClick={() => downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), timestampName("nhan-dang", "txt"))}><Download className="size-3.5" /> TXT</Button>
            <Button size="sm" variant="outline" disabled={!segments.length} onClick={() => downloadBlob(new Blob([toSrt(segments)], { type: "application/x-subrip;charset=utf-8" }), timestampName("phu-de", "srt"))}><Download className="size-3.5" /> Phụ đề SRT</Button>
            <Button size="sm" variant={compareOpen ? "secondary" : "ghost"} className="ml-auto" onClick={() => setCompareOpen((o) => !o)}>
              <ClipboardCheck className="size-3.5" /> Đối chiếu với văn bản gốc
            </Button>
          </div>
        </div>

        {compareOpen && <CompareView reference={reference} onReference={setReference} transcript={text} />}
      </section>

      <aside className="space-y-4">
        <section className="rounded-2xl border bg-card p-4 text-sm shadow-xs">
          <h2 className="font-semibold">Máy của bạn</h2>
          <p className="mt-2 flex items-center gap-2">
            {device === "webgpu" ? <Zap className="size-4 text-emerald-600" /> : <Cpu className="size-4 text-muted-foreground" />}
            {device === null ? "Chưa tải mô hình" : device === "webgpu" ? "Đang dùng GPU (WebGPU) — nhanh" : "Đang dùng CPU (WASM) — chậm hơn"}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Âm thanh được xử lý ngay trên trình duyệt, không tải lên máy chủ. Lần đầu cần tải mô hình; các lần sau dùng bản đã lưu.</p>
        </section>
        {segments.length > 0 && (
          <section className="rounded-2xl border bg-card p-4 shadow-xs">
            <h2 className="font-semibold">Theo mốc thời gian</h2>
            <ol className="mt-2 max-h-[420px] space-y-1.5 overflow-y-auto text-sm">
              {segments.map((s, i) => (
                <li key={i} className="flex gap-2">
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">{formatClock(s.start)}</span>
                  <span>{s.text.trim()}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </aside>

      {dialog && <LexiconDialog onClose={() => setDialog(false)} />}
    </div>
  );
}
