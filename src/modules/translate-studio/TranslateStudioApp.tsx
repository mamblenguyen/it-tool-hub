"use client";

// 365 Translate Studio — 100% free: every feature runs in the user's browser.
// - OCR: Tesseract.js (+ pdf.js for PDF), photos straight from the camera  - Live speech: Web Speech API (Chrome / Edge)
// - Audio file → text: Whisper / PhoWhisper (Transformers.js worker, shared with the Voice tool)
// - Translation: Google / MyMemory free endpoints called from the browser, fallback Opus-MT offline
// - Text to speech: Piper (offline, good Vietnamese) or the browser's own voices
// No Vercel function, no API key, no paid provider.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, Copy, Download, Languages, Loader2, Mic, MicOff, Pause, Play, RotateCcw, Square, UploadCloud, Volume2, Wand2 } from "lucide-react";
import { decodeToMono16k, formatClock, mergeWav, splitForSpeech } from "@/modules/voice/audio";
import { synthesize } from "@/modules/voice/piper";
import { STT_MODELS } from "@/modules/voice/stt-models";
import type { SttRequest, SttResponse } from "@/modules/voice/stt.worker";
import { CameraCapture } from "./CameraCapture";
import { ENGINE_LABEL, ENGINES, translateText, type EngineId, type OfflineTranslator, type Progress } from "./engines";
import { useStoredValue } from "./store";
import { countWords, detectLanguage, type LanguageCode } from "./text";
import type { TranslateRequest, TranslateResponse } from "./translate.worker";

type TabKey = "ocr" | "speech" | "audio" | "translate" | "tts";
type Status = "idle" | "processing" | "done" | "error";

type HistoryEntry = {
  id: string;
  kind: "translation" | "ocr" | "speech" | "audio";
  title: string;
  source: string;
  result: string;
  createdAt: string;
};

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const languageOptions = [
  { value: "en-US", label: "English" },
  { value: "vi-VN", label: "Tiếng Việt" },
] as const satisfies ReadonlyArray<{ value: LanguageCode; label: string }>;

const tabList: { key: TabKey; label: string }[] = [
  { key: "translate", label: "Dịch văn bản" },
  { key: "ocr", label: "Chụp / quét chữ" },
  { key: "speech", label: "Giọng nói trực tiếp" },
  { key: "audio", label: "File âm thanh" },
  { key: "tts", label: "Văn bản thành giọng nói" },
];

/** Piper voices (offline, downloaded once). Vietnamese voices are missing from most browsers, Piper fills the gap. */
const PIPER_VOICES: Record<LanguageCode, { id: string; name: string }[]> = {
  "vi-VN": [
    { id: "vi_VN-vais1000-medium", name: "Piper · VAIS1000 (~63MB)" },
    { id: "vi_VN-25hours_single-low", name: "Piper · 25hours (~63MB)" },
    { id: "vi_VN-vivos-x_low", name: "Piper · Vivos (~28MB)" },
  ],
  "en-US": [
    { id: "en_US-hfc_female-medium", name: "Piper · Nữ HFC (~63MB)" },
    { id: "en_US-lessac-medium", name: "Piper · Nữ Lessac (~63MB)" },
    { id: "en_US-ryan-medium", name: "Piper · Nam Ryan (~63MB)" },
  ],
};

const STORAGE_KEY = "translate-studio-history";
const ENGINE_KEY = "translate-studio-engine";
const MAX_TEXT = 20_000;
const MAX_AUDIO_MB = 200;

const whisperLanguage = (lang: LanguageCode) => (lang === "vi-VN" ? "vietnamese" : "english");
const sttModelsFor = (lang: LanguageCode) => STT_MODELS.filter((m) => lang === "vi-VN" || !m.vietnameseOnly);

const makeId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

const NO_HISTORY: HistoryEntry[] = [];
const isHistory = (value: unknown): value is HistoryEntry[] => Array.isArray(value);
const isEngine = (value: unknown): value is EngineId => ENGINES.some((e) => e.id === value);

const downloadText = (filename: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

/** Request/response bridge to a module worker, created lazily on first use. */
function useWorker<Req, Res extends { type: string; id?: number }>(create: () => Worker, onBroadcast?: (msg: Res) => void) {
  const worker = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, (r: Res) => void>());
  const seq = useRef(0);
  const broadcast = useRef(onBroadcast);
  useEffect(() => {
    broadcast.current = onBroadcast;
  });

  useEffect(() => () => worker.current?.terminate(), []);

  return useCallback(
    (build: (id: number) => Req, transfer: Transferable[] = []) =>
      new Promise<Res>((resolve) => {
        if (!worker.current) {
          const w = create();
          w.onmessage = (e: MessageEvent<Res>) => {
            const msg = e.data;
            if (msg.type === "progress") return broadcast.current?.(msg);
            // replies without an id ("ready" after a load, load errors) answer the oldest request: loads are awaited first
            const id = msg.id ?? pending.current.keys().next().value;
            const done = id !== undefined ? pending.current.get(id) : undefined;
            if (!done) return broadcast.current?.(msg);
            pending.current.delete(id!);
            done(msg);
          };
          worker.current = w;
        }
        const id = ++seq.current;
        pending.current.set(id, resolve);
        worker.current.postMessage(build(id), transfer);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
}

export function TranslateStudioApp() {
  const [activeTab, setActiveTab] = useState<TabKey>("translate");
  const [sourceLanguage, setSourceLanguage] = useState<LanguageCode>("en-US");
  const [targetLanguage, setTargetLanguage] = useState<LanguageCode>("vi-VN");
  const [engine, setEngine] = useStoredValue<EngineId>(ENGINE_KEY, "auto", isEngine);
  const [inputText, setInputText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [translateStatus, setTranslateStatus] = useState<Status>("idle");
  const [translateMessage, setTranslateMessage] = useState("");
  const [translateProgress, setTranslateProgress] = useState<Progress | null>(null);
  const [autoTranslate, setAutoTranslate] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const [ocrFile, setOcrFile] = useState<{ name: string; size: number } | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  /** Ảnh vừa chụp (xem lại bên cạnh chữ nhận dạng được) */
  const [ocrImage, setOcrImage] = useState<string | null>(null);
  /** Đọc chữ xong thì dịch ngay (chụp → dịch một bước) */
  const [translateAfterOcr, setTranslateAfterOcr] = useState(true);
  const [ocrText, setOcrText] = useState("");
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState<Status>("idle");
  const [ocrError, setOcrError] = useState("");

  const [speechText, setSpeechText] = useState("");
  const [speechStatus, setSpeechStatus] = useState<"idle" | "listening" | "error">("idle");
  const [speechError, setSpeechError] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechTextRef = useRef("");

  const [audioFile, setAudioFile] = useState<{ name: string; size: number; seconds?: number } | null>(null);
  const [audioText, setAudioText] = useState("");
  const [audioStatus, setAudioStatus] = useState<Status>("idle");
  const [audioMessage, setAudioMessage] = useState("");
  const [audioError, setAudioError] = useState("");
  const [sttModelChoice, setSttModelId] = useState(sttModelsFor("en-US")[0].id);
  const sttModels = sttModelsFor(sourceLanguage);
  const sttModelId = sttModels.some((m) => m.id === sttModelChoice) ? sttModelChoice : sttModels[0].id;
  const [sttDownload, setSttDownload] = useState<Record<string, { loaded: number; total: number }>>({});
  const sttReady = useRef<string | null>(null);

  const [ttsText, setTtsText] = useState("");
  const [ttsLanguage, setTtsLanguage] = useState<LanguageCode>("vi-VN");
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceChoice, setSelectedVoice] = useState(PIPER_VOICES["vi-VN"][0].id);
  const [ttsRate, setTtsRate] = useState(1);
  const [ttsStatus, setTtsStatus] = useState<"idle" | "loading" | "speaking" | "paused" | "error">("idle");
  const [ttsMessage, setTtsMessage] = useState("");
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [history, setHistory] = useStoredValue<HistoryEntry[]>(STORAGE_KEY, NO_HISTORY, isHistory);

  const summary = useMemo(() => ({ words: countWords(inputText), translatedWords: countWords(translatedText), ocrWords: countWords(ocrText) }), [inputText, ocrText, translatedText]);

  const persistHistory = useCallback((entry: Omit<HistoryEntry, "id" | "createdAt">) => {
    setHistory((prev) => [{ ...entry, id: makeId(), createdAt: new Date().toISOString() }, ...prev].slice(0, 12));
  }, [setHistory]);

  // ---------- Workers (created on first use only) ----------
  /** download progress of the offline model files, read by the progress timer (not rendered directly) */
  const offlineDownloadRef = useRef<Record<string, { loaded: number; total: number }>>({});
  const offlineWorker = useWorker<TranslateRequest, TranslateResponse>(
    () => new Worker(new URL("./translate.worker.ts", import.meta.url), { type: "module" }),
    (msg) => {
      if (msg.type === "progress") offlineDownloadRef.current = { ...offlineDownloadRef.current, [msg.file]: { loaded: msg.loaded, total: msg.total } };
    },
  );

  const runOffline: OfflineTranslator = useCallback(
    async (texts, model, onDownload) => {
      const timer = setInterval(() => {
        const files = Object.values(offlineDownloadRef.current);
        const total = files.reduce((s, f) => s + f.total, 0);
        if (total && files.some((f) => f.loaded < f.total)) onDownload(Math.round((files.reduce((s, f) => s + f.loaded, 0) / total) * 100));
      }, 300);
      try {
        const res = await offlineWorker((id) => ({ type: "translate", id, model, texts }));
        if (res.type === "error") throw new Error(res.message);
        if (res.type !== "result") throw new Error("Phản hồi không hợp lệ từ mô hình offline");
        return res.texts;
      } finally {
        clearInterval(timer);
      }
    },
    [offlineWorker],
  );

  const sttWorker = useWorker<SttRequest & { id?: number }, SttResponse & { id?: number }>(
    () => new Worker(new URL("../voice/stt.worker.ts", import.meta.url), { type: "module" }),
    (msg) => {
      if (msg.type === "progress") setSttDownload((d) => ({ ...d, [msg.file]: { loaded: msg.loaded, total: msg.total } }));
    },
  );

  // ---------- Translation ----------
  const handleTranslate = async (override?: string) => {
    const text = (override ?? inputText).trim();
    if (!text) {
      setTranslateStatus("error");
      setTranslateMessage("Văn bản đầu vào không được để trống.");
      return;
    }
    if (text.length > MAX_TEXT) {
      setTranslateStatus("error");
      setTranslateMessage(`Văn bản quá dài (${text.length.toLocaleString("vi-VN")} ký tự). Tối đa ${MAX_TEXT.toLocaleString("vi-VN")} ký tự mỗi lần dịch.`);
      return;
    }

    let source = sourceLanguage;
    let target = targetLanguage;
    let note = "";
    const detected = detectLanguage(text);
    if (detected && detected !== source) {
      source = detected;
      target = detected === "vi-VN" ? "en-US" : "vi-VN";
      setSourceLanguage(source);
      setTargetLanguage(target);
      note = ` · tự đổi chiều sang ${source === "vi-VN" ? "Việt → Anh" : "Anh → Việt"}`;
    }
    if (source === target) {
      setTranslatedText(text);
      setTranslateStatus("done");
      setTranslateMessage("Ngôn ngữ nguồn và đích giống nhau.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setTranslateStatus("processing");
    setTranslateMessage("");
    setTranslateProgress({ label: "Đang dịch...", percent: null });

    try {
      const result = await translateText(text, engine, { source, target, signal: controller.signal, onProgress: setTranslateProgress }, runOffline);
      if (controller.signal.aborted) return;
      setTranslatedText(result.text);
      setTtsText(result.text);
      setTtsLanguage(target);
      setTranslateStatus("done");
      setTranslateMessage(`Dịch bởi ${ENGINE_LABEL[result.engine]}${note}${result.notes.length ? ` (bỏ qua: ${result.notes.join("; ")})` : ""}`);
      persistHistory({ kind: "translation", title: `${source} → ${target} · ${ENGINE_LABEL[result.engine]}`, source: text, result: result.text });
    } catch (error) {
      if (controller.signal.aborted) return;
      setTranslateStatus("error");
      setTranslateMessage(error instanceof Error ? error.message : "Lỗi không xác định khi dịch.");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setTranslateProgress(null);
      }
    }
  };

  // Auto translate: online engines are rate-limited, so wait for a longer pause in typing.
  useEffect(() => {
    if (!autoTranslate || !inputText.trim()) return;
    const timeout = window.setTimeout(() => void handleTranslate(), 1200);
    return () => window.clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoTranslate, inputText]);

  const cancelTranslate = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setTranslateStatus("idle");
    setTranslateProgress(null);
    setTranslateMessage("Đã hủy.");
  };

  const swapLanguages = () => {
    setSourceLanguage(targetLanguage);
    setTargetLanguage(sourceLanguage);
    if (translatedText) {
      setInputText(translatedText);
      setTranslatedText(inputText);
    }
  };

  const sendToTranslate = (text: string) => {
    if (!text.trim()) return;
    setInputText(text);
    setActiveTab("translate");
  };

  // ---------- OCR ----------
  const handleOcrFile = async (file: File | null) => {
    if (!file) return;
    setOcrFile(file);
    setOcrImage(null);
    setOcrStatus("processing");
    setOcrProgress(0);
    setOcrError("");

    try {
      const { default: Tesseract } = await import("tesseract.js");
      let text = "";

      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        const { openPdf } = await import("@/modules/pdf-to-word/pdfjs");
        const pdf = await openPdf(file);
        const pageCount = Math.min(pdf.numPages, 15);

        for (let index = 1; index <= pageCount; index += 1) {
          const page = await pdf.getPage(index);
          // PDFs that already contain text do not need OCR: faster and exact
          const content = await page.getTextContent();
          const embedded = content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "")).join("").trim();
          if (embedded.length > 20) {
            text += `${embedded}\n\n`;
            setOcrProgress(Math.round((index / pageCount) * 100));
            continue;
          }
          const viewport = page.getViewport({ scale: 2 });
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Không thể tạo canvas cho PDF.");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvas, canvasContext: context, viewport }).promise;
          const result = await Tesseract.recognize(canvas, "eng+vie", {
            logger: ({ progress }) => {
              if (Number.isFinite(progress)) setOcrProgress(Math.min(100, Math.round(((index - 1 + progress) / pageCount) * 100)));
            },
          });
          text += `${result.data.text}\n\n`;
        }
      } else {
        const result = await Tesseract.recognize(file, "eng+vie", {
          logger: ({ progress }) => {
            if (Number.isFinite(progress)) setOcrProgress(Math.min(100, Math.round(progress * 100)));
          },
        });
        text = result.data.text;
      }

      finishOcr(text, file.name);
    } catch (error) {
      setOcrStatus("error");
      setOcrError(error instanceof Error ? error.message : "OCR thất bại do lỗi không xác định.");
    }
  };

  /** Chữ đọc được (từ file hoặc ảnh chụp): hiển thị, lưu lịch sử và dịch ngay nếu bật "Đọc xong dịch luôn". */
  const finishOcr = (text: string, source: string) => {
    const normalized = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (!normalized) {
      setOcrStatus("error");
      setOcrError("Không đọc được chữ nào. Hãy chụp gần hơn, đủ sáng, chữ nằm ngang và rõ nét.");
      return;
    }
    setOcrText(normalized);
    setOcrStatus("done");
    setOcrProgress(100);
    persistHistory({ kind: "ocr", title: "OCR", source, result: normalized });
    if (translateAfterOcr) {
      setInputText(normalized);
      setActiveTab("translate");
      void handleTranslate(normalized);
    }
  };

  /** Ảnh chụp từ camera → OCR (Tesseract, tiếng Anh + tiếng Việt) → (dịch). */
  const handleCapture = async (image: HTMLCanvasElement) => {
    setOcrImage(image.toDataURL("image/jpeg", 0.85));
    setOcrFile(null);
    setOcrStatus("processing");
    setOcrProgress(0);
    setOcrError("");
    try {
      const { default: Tesseract } = await import("tesseract.js");
      const result = await Tesseract.recognize(image, "eng+vie", {
        logger: ({ progress }) => {
          if (Number.isFinite(progress)) setOcrProgress(Math.min(100, Math.round(progress * 100)));
        },
      });
      finishOcr(result.data.text, `Ảnh chụp ${new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`);
    } catch (error) {
      setOcrStatus("error");
      setOcrError(error instanceof Error ? error.message : "Không đọc được chữ trong ảnh.");
    }
  };

  // ---------- Live speech (Web Speech API) ----------
  const startSpeechRecognition = () => {
    const w = window as typeof window & { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setSpeechError("Trình duyệt này chưa hỗ trợ nhận dạng giọng nói trực tiếp. Hãy dùng Chrome/Edge, hoặc ghi âm rồi dùng tab \"File âm thanh\" (chạy offline trên mọi trình duyệt).");
      setSpeechStatus("error");
      return;
    }

    const recognition = new Ctor();
    recognitionRef.current = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = sourceLanguage;
    const before = speechTextRef.current ? `${speechTextRef.current} ` : "";

    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = 0; index < event.results.length; index += 1) transcript += event.results[index][0]?.transcript ?? "";
      speechTextRef.current = (before + transcript).trim();
      setSpeechText(speechTextRef.current);
    };
    recognition.onerror = (event) => {
      const message = event.error === "not-allowed" ? "Bạn đã từ chối quyền microphone." : event.error === "no-speech" ? "Không phát hiện giọng nói." : event.error === "network" ? "Nhận dạng trực tiếp cần internet (dịch vụ của trình duyệt)." : `Lỗi nhận dạng giọng nói: ${event.error}`;
      setSpeechStatus("error");
      setSpeechError(message);
    };
    recognition.onend = () => {
      setSpeechStatus((s) => (s === "error" ? s : "idle"));
      // save once per session instead of on every interim result
      if (speechTextRef.current && speechTextRef.current !== before.trim()) persistHistory({ kind: "speech", title: "Giọng nói trực tiếp", source: "Microphone", result: speechTextRef.current });
    };

    recognition.start();
    setSpeechStatus("listening");
    setSpeechError("");
  };

  const stopSpeechRecognition = () => recognitionRef.current?.stop();

  // ---------- Audio file → text (Whisper in the browser) ----------
  const sttDownloadPercent = useMemo(() => {
    const files = Object.values(sttDownload);
    const total = files.reduce((s, f) => s + f.total, 0);
    return total ? Math.round((files.reduce((s, f) => s + f.loaded, 0) / total) * 100) : null;
  }, [sttDownload]);

  const handleAudioUpload = async (file: File | null) => {
    if (!file) return;
    setAudioFile({ name: file.name, size: file.size });
    setAudioStatus("processing");
    setAudioError("");
    setAudioText("");

    try {
      if (file.size > MAX_AUDIO_MB * 1024 * 1024) throw new Error(`File lớn hơn ${MAX_AUDIO_MB}MB.`);
      setAudioMessage("Đang đọc file âm thanh...");
      const { samples, seconds } = await decodeToMono16k(file);
      setAudioFile({ name: file.name, size: file.size, seconds });

      if (sttReady.current !== sttModelId) {
        setAudioMessage("Đang tải mô hình nhận dạng (chỉ lần đầu, sau đó dùng offline)...");
        setSttDownload({});
        const res = await sttWorker((id) => ({ type: "load", model: sttModelId, id }));
        if (res.type === "error") throw new Error(res.message);
        sttReady.current = sttModelId;
      }

      setAudioMessage(`Đang nhận dạng ${formatClock(seconds)} âm thanh... (máy yếu có thể mất vài phút)`);
      const res = await sttWorker((id) => ({ type: "transcribe", id, audio: samples, language: whisperLanguage(sourceLanguage) }), [samples.buffer]);
      if (res.type === "error") throw new Error(res.message);
      if (res.type !== "result") throw new Error("Phản hồi không hợp lệ từ mô hình nhận dạng.");
      if (!res.text) throw new Error("Không nghe thấy lời nói trong file.");

      setAudioText(res.text);
      setAudioStatus("done");
      setAudioMessage("");
      persistHistory({ kind: "audio", title: "Âm thanh → Văn bản", source: file.name, result: res.text });
    } catch (error) {
      setAudioStatus("error");
      setAudioMessage("");
      setAudioError(error instanceof Error ? error.message : "Không nhận dạng được file âm thanh.");
    }
  };

  // ---------- Text to speech ----------
  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const load = () => setBrowserVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", load);
      window.speechSynthesis.cancel();
      recognitionRef.current?.stop();
      abortRef.current?.abort();
    };
  }, []);

  const voiceChoices = useMemo(() => {
    const prefix = ttsLanguage.slice(0, 2);
    const native = browserVoices.filter((v) => v.lang.toLowerCase().startsWith(prefix)).map((v) => ({ id: `browser:${v.name}`, name: `Trình duyệt · ${v.name}` }));
    return [...PIPER_VOICES[ttsLanguage], ...native];
  }, [browserVoices, ttsLanguage]);

  const selectedVoice = voiceChoices.some((v) => v.id === voiceChoice) ? voiceChoice : (voiceChoices[0]?.id ?? "");

  useEffect(() => () => {
    if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl);
  }, [ttsAudioUrl]);

  const speakNow = async () => {
    const message = (ttsText || translatedText).trim();
    if (!message) return;
    window.speechSynthesis?.cancel();
    audioRef.current?.pause();
    setTtsMessage("");

    if (selectedVoice.startsWith("browser:")) {
      const utterance = new SpeechSynthesisUtterance(message);
      const voice = browserVoices.find((v) => `browser:${v.name}` === selectedVoice);
      if (voice) utterance.voice = voice;
      utterance.lang = ttsLanguage;
      utterance.rate = ttsRate;
      utterance.onend = () => setTtsStatus("idle");
      utterance.onerror = () => setTtsStatus("error");
      window.speechSynthesis.speak(utterance);
      setTtsStatus("speaking");
      return;
    }

    try {
      setTtsStatus("loading");
      const parts = splitForSpeech(message);
      const blobs: Blob[] = [];
      for (const [index, part] of parts.entries()) {
        setTtsMessage(parts.length > 1 ? `Đang tạo giọng đọc đoạn ${index + 1}/${parts.length}...` : "Đang tạo giọng đọc...");
        blobs.push(
          await synthesize(part, selectedVoice, (p) => {
            if (p.total) setTtsMessage(`Đang tải giọng đọc về máy (chỉ lần đầu): ${Math.round((p.loaded / p.total) * 100)}%`);
          }),
        );
      }
      const url = URL.createObjectURL(await mergeWav(blobs));
      setTtsAudioUrl(url);
      setTtsMessage("");
      setTimeout(() => {
        if (!audioRef.current) return;
        audioRef.current.playbackRate = ttsRate;
        void audioRef.current.play().catch(() => {});
      }, 50);
    } catch (error) {
      setTtsStatus("error");
      setTtsMessage(error instanceof Error ? error.message : "Không tạo được giọng đọc.");
    }
  };

  const pauseOrResume = () => {
    if (selectedVoice.startsWith("browser:")) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setTtsStatus("speaking");
      } else {
        window.speechSynthesis.pause();
        setTtsStatus("paused");
      }
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play();
    else audio.pause();
  };

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setTtsStatus("idle");
  };

  // ---------- UI ----------
  const input = "rounded-lg border bg-background px-3 py-2 text-sm";
  const ghostButton = "inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60";
  const primaryButton = "inline-flex items-center gap-2 rounded-lg bg-foreground px-3 py-2 text-sm text-background disabled:cursor-not-allowed disabled:opacity-60";
  const errorBox = "rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-600 dark:text-red-300";
  const dropZone = "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-muted-foreground/30 bg-muted/20 p-8 text-center text-sm text-muted-foreground hover:border-foreground/40";

  const languageSelect = (value: LanguageCode, onChange: (v: LanguageCode) => void, label: string) => (
    <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value as LanguageCode)} className={input}>
      {languageOptions.map((language) => (
        <option key={language.value} value={language.value}>{language.label}</option>
      ))}
    </select>
  );

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 md:px-8">
      <header className="rounded-2xl border bg-card p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-300">
              <Languages className="size-6" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.20em] text-muted-foreground">365 Translate Studio</p>
              <h1 className="text-2xl font-bold">Nội dung, giọng nói và bản dịch</h1>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 self-start rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 md:self-auto dark:text-emerald-200">
            <span className="size-2 rounded-full bg-emerald-500" /> Miễn phí 100% · xử lý ngay trên trình duyệt
          </span>
        </div>
      </header>

      <nav className="flex flex-wrap gap-2 rounded-2xl border bg-card p-2 shadow-sm">
        {tabList.map((tab) => (
          <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)} className={`rounded-xl px-3 py-2 text-sm font-medium transition ${activeTab === tab.key ? "bg-foreground text-background" : "bg-muted/60 text-muted-foreground hover:text-foreground"}`}>
            {tab.label}
          </button>
        ))}
      </nav>

      <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="min-w-0 space-y-5 rounded-2xl border bg-card p-4 shadow-sm">
          {activeTab === "translate" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Dịch văn bản</h2>
                <span className="text-xs text-muted-foreground">{inputText.length.toLocaleString("vi-VN")}/{MAX_TEXT.toLocaleString("vi-VN")} ký tự</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {languageSelect(sourceLanguage, setSourceLanguage, "Ngôn ngữ nguồn")}
                <button type="button" onClick={swapLanguages} className={ghostButton}>
                  <RotateCcw className="size-4" /> Hoán đổi
                </button>
                {languageSelect(targetLanguage, setTargetLanguage, "Ngôn ngữ đích")}
                <label className="ml-auto inline-flex items-center gap-2 text-sm text-muted-foreground">
                  <input type="checkbox" checked={autoTranslate} onChange={(event) => setAutoTranslate(event.target.checked)} />
                  Tự động dịch
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">Công cụ dịch:</span>
                <select aria-label="Công cụ dịch" value={engine} onChange={(event) => setEngine(event.target.value as EngineId)} className={input}>
                  {ENGINES.map((e) => (
                    <option key={e.id} value={e.id}>{e.label}</option>
                  ))}
                </select>
                <span className="text-xs text-muted-foreground">{ENGINES.find((e) => e.id === engine)?.note}</span>
              </div>

              <textarea value={inputText} onChange={(event) => setInputText(event.target.value)} placeholder="Nhập hoặc dán văn bản cần dịch..." className="min-h-[220px] w-full rounded-xl border bg-background p-3 text-sm outline-none" />

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => void handleTranslate()} className={primaryButton} disabled={translateStatus === "processing"}>
                  {translateStatus === "processing" ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />} {translateStatus === "processing" ? "Đang dịch..." : "Dịch ngay"}
                </button>
                {translateStatus === "processing" && (
                  <button type="button" onClick={cancelTranslate} className={ghostButton}>
                    <Square className="size-4" /> Hủy
                  </button>
                )}
                <button type="button" onClick={() => setInputText("")} className={ghostButton}>Xóa</button>
              </div>

              {translateProgress && (
                <div className="space-y-1 text-xs text-muted-foreground">
                  <div>{translateProgress.label}</div>
                  <div className="h-2 rounded bg-muted">
                    <div className={`h-full rounded bg-teal-500 transition-all ${translateProgress.percent === null ? "w-1/3 animate-pulse" : ""}`} style={translateProgress.percent === null ? undefined : { width: `${translateProgress.percent}%` }} />
                  </div>
                </div>
              )}

              {translateStatus === "error" && <p className={errorBox}>{translateMessage}</p>}
            </div>
          )}

          {activeTab === "ocr" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Chụp ảnh hoặc quét chữ từ file</h2>
                <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Tesseract · offline</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setCameraOpen((open) => !open)} className={cameraOpen ? ghostButton : primaryButton}>
                  <Camera className="size-4" /> {cameraOpen ? "Ẩn camera" : "Chụp ảnh để dịch"}
                </button>
                <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                  <input type="checkbox" checked={translateAfterOcr} onChange={(event) => setTranslateAfterOcr(event.target.checked)} />
                  Đọc xong dịch luôn
                </label>
              </div>

              {cameraOpen && <CameraCapture busy={ocrStatus === "processing"} onCapture={(image) => void handleCapture(image)} onClose={() => setCameraOpen(false)} />}

              <label className={dropZone}>
                <UploadCloud className="size-8" />
                <span>Hoặc tải lên JPG, PNG, WEBP hoặc PDF (tối đa 15 trang)</span>
                <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" className="hidden" onChange={(event) => { void handleOcrFile(event.target.files?.[0] ?? null); event.target.value = ""; }} />
              </label>

              {ocrImage && (
                <div className="rounded-xl border bg-muted/20 p-3 text-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element -- ảnh chụp tạm (data URL), không cần tối ưu */}
                  <img src={ocrImage} alt="Ảnh vừa chụp" className="max-h-56 w-full rounded-lg object-contain" />
                  {ocrStatus === "processing" && (
                    <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                      <div className="flex items-center gap-2"><Loader2 className="size-3 animate-spin" /> Đang đọc chữ trong ảnh... (lần đầu tải bộ nhận dạng ~10MB)</div>
                      <div className="h-2 rounded bg-muted"><div className="h-full rounded bg-teal-500" style={{ width: `${ocrProgress}%` }} /></div>
                    </div>
                  )}
                </div>
              )}

              {ocrFile && (
                <div className="rounded-xl border bg-muted/20 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-foreground">{ocrFile.name}</span>
                    <span className="shrink-0 text-muted-foreground">{(ocrFile.size / 1024 / 1024).toFixed(2)} MB</span>
                  </div>
                  {ocrStatus === "processing" && <div className="mt-3 h-2 rounded bg-muted"><div className="h-full rounded bg-teal-500" style={{ width: `${ocrProgress}%` }} /></div>}
                </div>
              )}

              {ocrError && <p className={errorBox}>{ocrError}</p>}

              {ocrText && (
                <>
                  <textarea value={ocrText} onChange={(event) => setOcrText(event.target.value)} className="min-h-[220px] w-full rounded-xl border bg-background p-3 text-sm outline-none" />
                  <button type="button" onClick={() => sendToTranslate(ocrText)} className={primaryButton}>
                    <Languages className="size-4" /> Dịch đoạn này
                  </button>
                </>
              )}
            </div>
          )}

          {activeTab === "speech" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Giọng nói trực tiếp</h2>
                <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Chrome / Edge</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {languageSelect(sourceLanguage, setSourceLanguage, "Ngôn ngữ nói")}
                <button type="button" onClick={speechStatus === "listening" ? stopSpeechRecognition : startSpeechRecognition} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-white ${speechStatus === "listening" ? "bg-red-500 hover:bg-red-600" : "bg-blue-500 hover:bg-blue-600"}`}>
                  {speechStatus === "listening" ? <MicOff className="size-4" /> : <Mic className="size-4" />} {speechStatus === "listening" ? "Dừng" : "Bắt đầu nói"}
                </button>
                <button type="button" onClick={() => { speechTextRef.current = ""; setSpeechText(""); }} className={ghostButton}>Xóa</button>
              </div>

              {speechError && <p className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-700 dark:text-amber-200">{speechError}</p>}

              <textarea value={speechText} onChange={(event) => { speechTextRef.current = event.target.value; setSpeechText(event.target.value); }} placeholder="Văn bản nhận dạng sẽ xuất hiện ở đây..." className="min-h-[240px] w-full rounded-xl border bg-background p-3 text-sm outline-none" />
              <button type="button" onClick={() => sendToTranslate(speechText)} disabled={!speechText.trim()} className={primaryButton}>
                <Languages className="size-4" /> Dịch đoạn này
              </button>
            </div>
          )}

          {activeTab === "audio" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Chuyển file âm thanh thành văn bản</h2>
                <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Whisper · offline</span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-sm">
                {languageSelect(sourceLanguage, setSourceLanguage, "Ngôn ngữ trong file")}
                <select aria-label="Mô hình nhận dạng" value={sttModelId} onChange={(event) => setSttModelId(event.target.value)} className={input} disabled={audioStatus === "processing"}>
                  {sttModels.map((m) => (
                    <option key={m.id} value={m.id}>{m.name} · {m.size}</option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-muted-foreground">Mô hình tải về trình duyệt một lần, sau đó nhận dạng ngay trên máy: không giới hạn dung lượng của Vercel, file không rời khỏi máy bạn.</p>

              <label className={dropZone}>
                <UploadCloud className="size-8" />
                <span>Upload MP3, WAV, M4A, OGG, WEBM, MP4 (tối đa {MAX_AUDIO_MB}MB)</span>
                <input type="file" accept="audio/*,video/mp4,video/webm,.mp3,.wav,.m4a,.flac,.ogg,.mp4,.webm" className="hidden" disabled={audioStatus === "processing"} onChange={(event) => { void handleAudioUpload(event.target.files?.[0] ?? null); event.target.value = ""; }} />
              </label>

              {audioFile && (
                <div className="rounded-xl border bg-muted/20 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-foreground">{audioFile.name}</span>
                    <span className="shrink-0 text-muted-foreground">{(audioFile.size / 1024 / 1024).toFixed(2)} MB{audioFile.seconds ? ` · ${formatClock(audioFile.seconds)}` : ""}</span>
                  </div>
                  {audioStatus === "processing" && (
                    <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                      <div className="flex items-center gap-2"><Loader2 className="size-3 animate-spin" /> {audioMessage}</div>
                      {sttDownloadPercent !== null && sttDownloadPercent < 100 && <div className="h-2 rounded bg-muted"><div className="h-full rounded bg-teal-500" style={{ width: `${sttDownloadPercent}%` }} /></div>}
                    </div>
                  )}
                </div>
              )}

              {audioError && <p className={errorBox}>{audioError}</p>}

              {audioText && (
                <>
                  <textarea value={audioText} onChange={(event) => setAudioText(event.target.value)} className="min-h-[220px] w-full rounded-xl border bg-background p-3 text-sm outline-none" />
                  <button type="button" onClick={() => sendToTranslate(audioText)} className={primaryButton}>
                    <Languages className="size-4" /> Dịch đoạn này
                  </button>
                </>
              )}
            </div>
          )}

          {activeTab === "tts" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Văn bản thành giọng nói</h2>
                <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Piper · offline</span>
              </div>

              <textarea value={ttsText} onChange={(event) => setTtsText(event.target.value)} placeholder="Nhập văn bản cần đọc..." className="min-h-[220px] w-full rounded-xl border bg-background p-3 text-sm outline-none" />

              <div className="flex flex-wrap items-center gap-2">
                {languageSelect(ttsLanguage, setTtsLanguage, "Ngôn ngữ đọc")}
                <select aria-label="Giọng đọc" value={selectedVoice} onChange={(event) => setSelectedVoice(event.target.value)} className={`${input} max-w-full`}>
                  {voiceChoices.map((voice) => (
                    <option key={voice.id} value={voice.id}>{voice.name}</option>
                  ))}
                </select>
                <input type="range" aria-label="Tốc độ đọc" min="0.7" max="1.7" step="0.1" value={ttsRate} onChange={(event) => { const rate = Number(event.target.value); setTtsRate(rate); if (audioRef.current) audioRef.current.playbackRate = rate; }} className="w-28" />
                <span className="text-sm text-muted-foreground">Tốc độ {ttsRate.toFixed(1)}x</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => void speakNow()} disabled={ttsStatus === "loading" || !(ttsText || translatedText).trim()} className={primaryButton}>
                  {ttsStatus === "loading" ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />} {ttsStatus === "loading" ? "Đang tạo..." : "Phát âm"}
                </button>
                <button type="button" onClick={pauseOrResume} className={ghostButton}>
                  {ttsStatus === "paused" ? <Play className="size-4" /> : <Pause className="size-4" />} {ttsStatus === "paused" ? "Tiếp tục" : "Tạm dừng"}
                </button>
                <button type="button" onClick={stopSpeaking} className={ghostButton}>Dừng</button>
              </div>

              {ttsMessage && <p className={ttsStatus === "error" ? errorBox : "text-xs text-muted-foreground"}>{ttsMessage}</p>}

              {ttsAudioUrl && !selectedVoice.startsWith("browser:") && (
                <div className="space-y-2">
                  <audio ref={audioRef} src={ttsAudioUrl} controls className="w-full" onPlay={() => setTtsStatus("speaking")} onPause={() => setTtsStatus((s) => (s === "speaking" ? "paused" : s))} onEnded={() => setTtsStatus("idle")} />
                  <a href={ttsAudioUrl} download="translate-studio-voice.wav" className={ghostButton}>
                    <Download className="size-4" /> Tải WAV
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        <aside className="min-w-0 space-y-4 rounded-2xl border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Bản dịch</h2>
            <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{translateStatus === "processing" ? "Đang xử lý" : "Sẵn sàng"}</div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Từ", value: summary.words },
              { label: "Bản dịch", value: summary.translatedWords },
              { label: "OCR", value: summary.ocrWords },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border bg-muted/20 p-3">
                <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{s.label}</div>
                <div className="mt-2 text-xl font-bold">{s.value}</div>
              </div>
            ))}
          </div>

          <textarea value={translatedText} onChange={(event) => setTranslatedText(event.target.value)} className="min-h-[250px] w-full rounded-xl border bg-background p-3 text-sm outline-none" placeholder="Bản dịch xuất hiện ở đây..." />

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void navigator.clipboard?.writeText(translatedText)} disabled={!translatedText} className={ghostButton}>
              <Copy className="size-4" /> Sao chép
            </button>
            <button type="button" onClick={() => downloadText("translate-studio-output.txt", translatedText)} disabled={!translatedText} className={ghostButton}>
              <Download className="size-4" /> Tải TXT
            </button>
            <button type="button" onClick={() => { setTtsText(translatedText); setTtsLanguage(targetLanguage); setActiveTab("tts"); }} disabled={!translatedText} className={ghostButton}>
              <Volume2 className="size-4" /> Đọc bản dịch
            </button>
          </div>

          {translateStatus === "done" && translateMessage && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-700 dark:text-emerald-200">
              <div className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0" /> <span className="min-w-0 break-words">{translateMessage}</span></div>
            </div>
          )}

          <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Lịch sử gần đây (lưu trên máy này)</h3>
              <button type="button" onClick={() => setHistory([])} className="text-xs text-muted-foreground hover:text-foreground">Xóa</button>
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-muted-foreground">Chưa có lịch sử nào.</p>
            ) : (
              <ul className="space-y-2">
                {history.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (entry.kind === "translation") {
                          setInputText(entry.source);
                          setTranslatedText(entry.result);
                          setActiveTab("translate");
                        } else {
                          sendToTranslate(entry.result);
                        }
                      }}
                      className="w-full rounded-lg border bg-background p-2 text-left text-xs hover:border-foreground/30"
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-foreground">{entry.title}</span>
                        <span className="shrink-0 text-muted-foreground">{new Date(entry.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                      <p className="line-clamp-2 text-muted-foreground">{entry.result}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </section>
    </main>
  );
}
