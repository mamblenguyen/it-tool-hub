// Browser-only audio helpers for the "Giọng nói" tool. Nothing here leaves the user's machine.

export const STT_SAMPLE_RATE = 16_000;

/** Decodes any audio/video file the browser understands into mono 16 kHz samples (what Whisper expects). */
export async function decodeToMono16k(blob: Blob): Promise<{ samples: Float32Array; seconds: number }> {
  const buffer = await blob.arrayBuffer();
  const ctx = new AudioContext({ sampleRate: STT_SAMPLE_RATE });
  try {
    const audio = await ctx.decodeAudioData(buffer);
    const out = new Float32Array(audio.length);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const ch = audio.getChannelData(c);
      for (let i = 0; i < ch.length; i++) out[i] += ch[i] / audio.numberOfChannels;
    }
    return { samples: out, seconds: audio.duration };
  } finally {
    void ctx.close();
  }
}

type WavParts = { format: Uint8Array; data: Uint8Array };

/** Splits a RIFF/WAVE file into its "fmt " chunk and PCM "data" chunk. */
function readWav(bytes: Uint8Array): WavParts {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("Không phải file WAV");
  let format: Uint8Array | null = null;
  let data: Uint8Array | null = null;
  let o = 12;
  while (o + 8 <= bytes.length) {
    const id = tag(o);
    const size = view.getUint32(o + 4, true);
    const body = bytes.subarray(o + 8, Math.min(o + 8 + size, bytes.length));
    if (id === "fmt ") format = body;
    if (id === "data") data = body;
    o += 8 + size + (size % 2);
  }
  if (!format || !data) throw new Error("File WAV thiếu dữ liệu");
  return { format, data };
}

/** 16-bit PCM samples of a WAV file, down-mixed to mono. */
function readPcm16(bytes: Uint8Array): { rate: number; samples: Int16Array } {
  const { format, data } = readWav(bytes);
  const fmt = new DataView(format.buffer, format.byteOffset, format.byteLength);
  const channels = fmt.getUint16(2, true);
  const rate = fmt.getUint32(4, true);
  const bits = fmt.getUint16(14, true);
  if (bits !== 16) throw new Error(`WAV ${bits}-bit chưa được hỗ trợ`);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const frames = Math.floor(data.byteLength / (2 * channels));
  const samples = new Int16Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) sum += view.getInt16((i * channels + c) * 2, true);
    samples[i] = Math.round(sum / channels);
  }
  return { rate, samples };
}

/** Linear resampling — enough for speech joined from voices with different sample rates. */
function resample(samples: Int16Array, from: number, to: number): Int16Array {
  if (from === to) return samples;
  const out = new Int16Array(Math.round((samples.length * to) / from));
  const step = from / to;
  for (let i = 0; i < out.length; i++) {
    const pos = i * step;
    const j = Math.floor(pos);
    const a = samples[j] ?? 0;
    const b = samples[j + 1] ?? a;
    out[i] = Math.round(a + (b - a) * (pos - j));
  }
  return out;
}

/** Writes mono 16-bit PCM samples as a WAV file. */
export function encodeWav(samples: Int16Array, rate: number): Blob {
  const out = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(out.buffer);
  const write = (o: number, s: string) => [...s].forEach((c, i) => (out[o + i] = c.charCodeAt(0)));
  write(0, "RIFF");
  view.setUint32(4, out.length - 8, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => view.setInt16(44 + i * 2, v, true));
  return new Blob([out], { type: "audio/wav" });
}

/**
 * Joins WAV files (one per sentence) into a single WAV, with a short pause between them.
 * Parts may come from different voices (Vietnamese + English) with different sample rates: everything is converted
 * to the highest rate.
 */
export async function mergeWav(parts: Blob[], pauseMs = 250): Promise<Blob> {
  if (parts.length === 1) return parts[0];
  const decoded = await Promise.all(parts.map(async (p) => readPcm16(new Uint8Array(await p.arrayBuffer()))));
  const rate = Math.max(...decoded.map((d) => d.rate));
  const pieces = decoded.map((d) => resample(d.samples, d.rate, rate));
  const pause = Math.round((rate * pauseMs) / 1000);
  const total = pieces.reduce((n, p) => n + p.length, 0) + pause * (pieces.length - 1);
  const all = new Int16Array(total); // starts as silence
  let o = 0;
  for (const p of pieces) {
    all.set(p, o);
    o += p.length + pause;
  }
  return encodeWav(all, rate);
}

/** Splits long text into sentence-sized pieces so the voice model gets manageable inputs. */
export function splitForSpeech(text: string, maxChars = 280): string[] {
  const sentences = text
    .replace(/\r/g, "")
    .split(/(?<=[.!?…;:])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const s of sentences) {
    if (s.length <= maxChars) {
      out.push(s);
      continue;
    }
    // very long sentence: cut at commas, then at spaces
    let rest = s;
    while (rest.length > maxChars) {
      let cut = rest.lastIndexOf(",", maxChars);
      if (cut < maxChars / 2) cut = rest.lastIndexOf(" ", maxChars);
      if (cut <= 0) cut = maxChars;
      out.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

const pad = (n: number, w = 2) => String(Math.floor(n)).padStart(w, "0");

/** 75.4 → "01:15" (or "1:01:15") */
export function formatClock(seconds: number) {
  const s = Math.max(0, seconds);
  const h = Math.floor(s / 3600);
  return h ? `${h}:${pad((s % 3600) / 60)}:${pad(s % 60)}` : `${pad(s / 60)}:${pad(s % 60)}`;
}

/** 75.4 → "00:01:15,400" */
function srtTime(seconds: number) {
  const s = Math.max(0, seconds);
  return `${pad(s / 3600)}:${pad((s % 3600) / 60)}:${pad(s % 60)},${pad(Math.round((s % 1) * 1000), 3)}`;
}

export type Segment = { start: number; end: number; text: string };

export function toSrt(segments: Segment[]) {
  return segments.map((seg, i) => `${i + 1}\n${srtTime(seg.start)} --> ${srtTime(seg.end)}\n${seg.text.trim()}\n`).join("\n");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function timestampName(prefix: string, ext: string) {
  const d = new Date();
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `${prefix}-${stamp}.${ext}`;
}
