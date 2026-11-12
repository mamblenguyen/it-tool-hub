/// <reference lib="webworker" />
// Offline translation (Opus-MT, Helsinki-NLP) running in the browser with Transformers.js.
// Free, private and works without internet after the first download (~100MB per direction, cached by the browser).
import { pipeline } from "@huggingface/transformers";

export type TranslateRequest =
  | { type: "load"; model: string }
  | { type: "translate"; id: number; model: string; texts: string[] };

export type TranslateResponse =
  | { type: "progress"; file: string; loaded: number; total: number }
  | { type: "ready"; model: string }
  | { type: "result"; id: number; texts: string[] }
  | { type: "error"; id?: number; message: string };

type Translator = (texts: string[], options?: Record<string, unknown>) => Promise<{ translation_text: string }[]>;

/** One pipeline per direction (en→vi, vi→en), loaded lazily and kept for the session. */
const translators = new Map<string, Promise<Translator>>();

const post = (msg: TranslateResponse) => (self as unknown as Worker).postMessage(msg);

function get(model: string) {
  let translator = translators.get(model);
  if (!translator) {
    translator = pipeline("translation", model, {
      device: "wasm",
      dtype: "q8",
      progress_callback: (p: { status?: string; file?: string; loaded?: number; total?: number }) => {
        if (p.status === "progress" && p.file) post({ type: "progress", file: p.file, loaded: p.loaded ?? 0, total: p.total ?? 0 });
      },
    }) as unknown as Promise<Translator>;
    translators.set(model, translator);
    translator.catch(() => translators.delete(model)); // allow a retry after a network error
  }
  return translator;
}

self.addEventListener("message", async (event: MessageEvent<TranslateRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === "load") {
      await get(msg.model);
      post({ type: "ready", model: msg.model });
      return;
    }
    const translate = await get(msg.model);
    const out = await translate(msg.texts, { max_new_tokens: 512 });
    post({ type: "result", id: msg.id, texts: out.map((o) => o.translation_text) });
  } catch (e) {
    post({ type: "error", id: msg.type === "translate" ? msg.id : undefined, message: e instanceof Error ? e.message : String(e) });
  }
});
