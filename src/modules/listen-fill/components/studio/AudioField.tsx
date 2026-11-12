"use client";

/**
 * Âm thanh của một bài: chọn MP3/WAV (lưu tạm trong IndexedDB — chưa phải đã lên Vercel), nghe thử,
 * xem dung lượng/thời lượng, đổi/xoá file; hoặc cấu hình giọng đọc trình duyệt và nghe thử.
 */
import { useEffect, useRef, useState } from "react";
import { FileAudio, Trash2, Upload, Volume2 } from "lucide-react";
import { deleteAudio, getAudio, isAudioFile, putAudio, readAudioDuration, type StoredAudio } from "../../services/drafts";
import type { Lesson } from "../../types/lesson";
import { splitSentences } from "../../utils/text";
import { pickVoice, speechSupported, useVoices, voicesFor } from "../../hooks/useVoices";

const formatBytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

export function AudioField({ lesson, onChange, onAudioStored, maxAudioMb = 4 }: { lesson: Lesson; onChange: (audio: Lesson["audio"]) => void; onAudioStored: () => void; maxAudioMb?: number }) {
  const MAX_AUDIO_BYTES = maxAudioMb * 1024 * 1024;
  const voices = useVoices();
  const [stored, setStored] = useState<StoredAudio | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const src = lesson.audio.src;
  const languageVoices = voicesFor(voices, lesson.locale);

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    (async () => {
      if (src?.startsWith("idb:")) {
        const audio = await getAudio(src.slice(4));
        if (cancelled) return;
        setStored(audio);
        if (audio) {
          url = URL.createObjectURL(audio.blob);
          setPreviewUrl(url);
        } else setPreviewUrl(null);
      } else {
        setStored(null);
        setPreviewUrl(src ?? null);
      }
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [src]);

  const pick = async (file: File) => {
    setError(null);
    if (!isAudioFile(file)) return setError("Chỉ nhận file MP3 hoặc WAV.");
    if (file.size > MAX_AUDIO_BYTES) return setError(`File quá lớn (${formatBytes(file.size)}). Tối đa ${maxAudioMb} MB mỗi bài — hãy nén MP3 ở 64 kbps (mỗi phút ≈ 0,5 MB).`);
    setBusy(true);
    try {
      const key = `${lesson.id}-${Date.now()}`;
      const duration = await readAudioDuration(file);
      await putAudio({ key, name: file.name, type: file.type || "audio/mpeg", size: file.size, duration, lessonId: lesson.id, blob: file, addedAt: new Date().toISOString() });
      if (src?.startsWith("idb:")) await deleteAudio(src.slice(4));
      onChange({ ...lesson.audio, src: `idb:${key}`, mode: lesson.audio.mode === "tts" ? "auto" : lesson.audio.mode });
      onAudioStored();
    } catch (e) {
      setError(e instanceof Error ? `Không lưu được file vào trình duyệt: ${e.message}` : "Không lưu được file vào trình duyệt.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (src?.startsWith("idb:")) await deleteAudio(src.slice(4));
    onChange({ ...lesson.audio, src: undefined, mode: lesson.audio.mode === "mp3" ? "auto" : lesson.audio.mode, ttsEnabled: true });
    onAudioStored();
  };

  const testVoice = () => {
    if (!speechSupported()) return;
    const sentence = splitSentences(lesson.transcript, lesson.locale)[0] ?? lesson.title;
    const voice = pickVoice(voices, lesson.locale, lesson.audio.ttsVoice);
    const u = new SpeechSynthesisUtterance(sentence);
    u.lang = voice?.lang ?? lesson.locale;
    if (voice) u.voice = voice;
    u.rate = lesson.audio.ttsRate ?? 1;
    u.pitch = lesson.audio.ttsPitch ?? 1;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  const field = "rounded-lg border bg-background px-2 py-1.5 text-sm outline-none focus:border-violet-500";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          Nguồn âm thanh
          <select value={lesson.audio.mode} onChange={(e) => onChange({ ...lesson.audio, mode: e.target.value as Lesson["audio"]["mode"] })} className={field}>
            <option value="auto">Tự động (MP3 nếu có, không thì giọng đọc)</option>
            <option value="mp3">Chỉ MP3</option>
            <option value="tts">Chỉ giọng đọc trình duyệt</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="accent-violet-600" checked={lesson.audio.ttsEnabled} onChange={(e) => onChange({ ...lesson.audio, ttsEnabled: e.target.checked })} />
          Cho phép dùng giọng đọc trình duyệt khi không có / lỗi MP3
        </label>
      </div>

      {lesson.audio.mode !== "tts" && (
        <div className="rounded-xl border p-3">
          {src ? (
            <div className="flex flex-wrap items-center gap-3">
              <FileAudio className="h-8 w-8 text-violet-500" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium">{stored?.name ?? src.split("/").pop()}</p>
                <p className="text-xs text-muted-foreground">
                  {stored ? `${formatBytes(stored.size)}${stored.duration ? ` · ${stored.duration.toFixed(1)} giây` : ""} · lưu tạm trong trình duyệt (chưa xuất bản)` : src.startsWith("idb:") ? "Không tìm thấy file trong bản nháp — hãy chọn lại" : `File đã xuất bản: ${src}`}
                </p>
              </div>
              <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-accent">
                Đổi file
              </button>
              <button type="button" onClick={remove} className="rounded-lg border p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30" aria-label="Gỡ file audio">
                <Trash2 className="h-4 w-4" />
              </button>
              {previewUrl && <audio controls preload="none" src={previewUrl} className="w-full" />}
            </div>
          ) : (
            <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed py-5 text-sm text-muted-foreground hover:bg-accent">
              <Upload className="h-4 w-4" /> {busy ? "Đang lưu…" : "Chọn file MP3 / WAV từ máy (tối đa 30 MB)"}
            </button>
          )}
          <input ref={inputRef} type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
          <p className="mt-2 text-xs text-muted-foreground">
            Mẹo: với bài nhiều câu, nhập thời điểm bắt đầu/kết thúc (giây) cho từng câu hỏi để người chơi chỉ nghe đúng câu đó. WAV dung lượng lớn — nên chuyển sang MP3 trước khi xuất bản.
          </p>
        </div>
      )}

      {lesson.audio.ttsEnabled && (
        <div className="grid gap-3 rounded-xl border p-3 text-sm sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <label className="grid gap-1">
            Giọng đọc ưu tiên
            <select value={lesson.audio.ttsVoice ?? ""} onChange={(e) => onChange({ ...lesson.audio, ttsVoice: e.target.value || undefined })} className={field}>
              <option value="">Tự chọn theo {lesson.locale}</option>
              {languageVoices.map((v) => (
                <option key={v.voiceURI} value={v.name}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Tốc độ đọc: {(lesson.audio.ttsRate ?? 1).toFixed(2)}
            <input type="range" min={0.5} max={1.5} step={0.05} value={lesson.audio.ttsRate ?? 1} onChange={(e) => onChange({ ...lesson.audio, ttsRate: Number(e.target.value) })} className="accent-violet-600" />
          </label>
          <label className="grid gap-1">
            Cao độ: {(lesson.audio.ttsPitch ?? 1).toFixed(1)}
            <input type="range" min={0.5} max={1.5} step={0.1} value={lesson.audio.ttsPitch ?? 1} onChange={(e) => onChange({ ...lesson.audio, ttsPitch: Number(e.target.value) })} className="accent-violet-600" />
          </label>
          <button type="button" onClick={testVoice} disabled={!speechSupported()} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 font-medium hover:bg-accent disabled:opacity-50">
            <Volume2 className="h-4 w-4" /> Nghe thử
          </button>
          {speechSupported() && voices.length > 0 && languageVoices.length === 0 && (
            <p className="text-xs text-amber-700 sm:col-span-4 dark:text-amber-300">Trình duyệt trên máy này không có giọng {lesson.locale}. Người chơi trên máy khác có thể có — danh sách giọng phụ thuộc từng thiết bị.</p>
          )}
          {!speechSupported() && <p className="text-xs text-amber-700 sm:col-span-4 dark:text-amber-300">Trình duyệt này không hỗ trợ giọng đọc (Speech Synthesis).</p>}
        </div>
      )}
    </div>
  );
}
