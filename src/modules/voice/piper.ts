// Browser-only wrapper around @mintplex-labs/piper-tts-web.
//
// Why this exists:
// 1. The library hard-codes onnxruntime-web's wasm files to cdnjs 1.18.0, while the onnxruntime-web it actually
//    imports is newer (1.31.x). The newer runtime asks for `ort-wasm-simd-threaded.mjs`, which that old cdnjs folder
//    does not have → "no available backend found ... Failed to fetch dynamically imported module".
//    We point it at the wasm files of the exact installed version instead.
// 2. TtsSession is a singleton that keeps the first voice's model forever: asking for another voice only changes the
//    `voiceId` label. We create one session per voice ourselves (clearing the singleton slot around each creation) and
//    keep them, so a text that mixes Vietnamese and English sentences does not reload a model at every switch.

type Piper = typeof import("@mintplex-labs/piper-tts-web");
type Progress = (p: { url: string; total: number; loaded: number }) => void;

const FALLBACK_ORT_VERSION = "1.31.1";

let libs: Promise<{ tts: Piper; wasmPaths: { onnxWasm: string; piperData: string; piperWasm: string } }> | null = null;
type Session = Awaited<ReturnType<Piper["TtsSession"]["create"]>>;
/** One loaded model per voice, most recently used last. */
const sessions = new Map<string, Promise<Session>>();
const MAX_SESSIONS = 3;

function load() {
  libs ??= (async () => {
    const [tts, ortModule] = await Promise.all([import("@mintplex-labs/piper-tts-web"), import("onnxruntime-web/wasm")]);
    const ort = (ortModule as { default?: unknown }).default ?? ortModule;
    const version = (ort as { env?: { versions?: { web?: string } } }).env?.versions?.web ?? FALLBACK_ORT_VERSION;
    return {
      tts,
      wasmPaths: {
        onnxWasm: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${version}/dist/`,
        piperData: `${tts.WASM_BASE}.data`,
        piperWasm: `${tts.WASM_BASE}.wasm`,
      },
    };
  })();
  libs.catch(() => (libs = null)); // allow a retry after a network error
  return libs;
}

function sessionFor(tts: Piper, wasmPaths: Parameters<Piper["TtsSession"]["create"]>[0]["wasmPaths"], voiceId: string, progress?: Progress) {
  let session = sessions.get(voiceId);
  if (session) {
    sessions.delete(voiceId); // move to the end (most recently used)
    sessions.set(voiceId, session);
    return session;
  }
  // The constructor runs synchronously inside create(): clear the singleton slot before, so a new model is loaded,
  // and after, so the library's own helpers never pick up this session by accident.
  tts.TtsSession._instance = null;
  session = tts.TtsSession.create({ voiceId: voiceId as never, progress, wasmPaths });
  tts.TtsSession._instance = null;
  sessions.set(voiceId, session);
  session.catch(() => sessions.delete(voiceId)); // a failed load must not be reused by the next attempt
  while (sessions.size > MAX_SESSIONS) sessions.delete(sessions.keys().next().value!);
  return session;
}

/** Synthesizes one piece of text with the given voice. Returns a WAV blob. */
export async function synthesize(text: string, voiceId: string, progress?: Progress): Promise<Blob> {
  const { tts, wasmPaths } = await load();
  const session = await sessionFor(tts, wasmPaths, voiceId, progress);
  return session.predict(text);
}

export async function storedVoices(): Promise<string[]> {
  const { tts } = await load();
  return tts.stored();
}

export async function removeVoice(voiceId: string) {
  const { tts } = await load();
  await tts.remove(voiceId as never);
  sessions.delete(voiceId);
}
