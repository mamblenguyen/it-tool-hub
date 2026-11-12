/**
 * Kho bản nháp của Content Studio trong IndexedDB (bài học + file audio).
 * File upload chỉ nằm trong trình duyệt này cho tới khi được xuất gói ZIP và đưa vào dự án — KHÔNG phải đã lưu lên Vercel.
 * Nếu trình duyệt không cho dùng IndexedDB (chế độ ẩn danh chặn, bộ nhớ đầy…) thì dùng bộ nhớ tạm và báo cho người dùng.
 */
import type { Lesson } from "../types/lesson";

export type StoredAudio = { key: string; name: string; type: string; size: number; duration: number | null; lessonId: string | null; blob: Blob; addedAt: string };
export type DraftRecord = { lesson: Lesson; savedAt: string };

const DB_NAME = "listen-fill-studio";
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memoryLessons = new Map<string, DraftRecord>();
const memoryAudio = new Map<string, StoredAudio>();

export function storageMode(): Promise<"indexeddb" | "memory"> {
  return openDb().then((db) => (db ? "indexeddb" : "memory"));
}

function openDb(): Promise<IDBDatabase | null> {
  dbPromise ??= new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("lessons")) db.createObjectStore("lessons", { keyPath: "lesson.id" });
        if (!db.objectStoreNames.contains("audio")) db.createObjectStore("audio", { keyPath: "key" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function run<T>(store: "lessons" | "audio", mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        if (!db) return reject(new Error("IndexedDB không khả dụng"));
        const tx = db.transaction(store, mode);
        const request = action(tx.objectStore(store));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Lỗi IndexedDB"));
      }),
  );
}

export async function listDrafts(): Promise<DraftRecord[]> {
  if (!(await openDb())) return [...memoryLessons.values()];
  return run<DraftRecord[]>("lessons", "readonly", (s) => s.getAll() as IDBRequest<DraftRecord[]>);
}

export async function saveDraft(lesson: Lesson): Promise<DraftRecord> {
  const record: DraftRecord = { lesson: { ...lesson, updatedAt: new Date().toISOString() }, savedAt: new Date().toISOString() };
  if (!(await openDb())) memoryLessons.set(lesson.id, record);
  else await run("lessons", "readwrite", (s) => s.put(record));
  return record;
}

export async function deleteDraft(id: string): Promise<void> {
  if (!(await openDb())) memoryLessons.delete(id);
  else await run("lessons", "readwrite", (s) => s.delete(id));
}

export async function listAudio(): Promise<StoredAudio[]> {
  if (!(await openDb())) return [...memoryAudio.values()];
  return run<StoredAudio[]>("audio", "readonly", (s) => s.getAll() as IDBRequest<StoredAudio[]>);
}

export async function getAudio(key: string): Promise<StoredAudio | null> {
  if (!(await openDb())) return memoryAudio.get(key) ?? null;
  return (await run<StoredAudio | undefined>("audio", "readonly", (s) => s.get(key) as IDBRequest<StoredAudio | undefined>)) ?? null;
}

export async function putAudio(audio: StoredAudio): Promise<void> {
  if (!(await openDb())) memoryAudio.set(audio.key, audio);
  else await run("audio", "readwrite", (s) => s.put(audio));
}

export async function deleteAudio(key: string): Promise<void> {
  if (!(await openDb())) memoryAudio.delete(key);
  else await run("audio", "readwrite", (s) => s.delete(key));
}

/** Đọc thời lượng file audio bằng thẻ <audio> (không giải mã cả file). */
export function readAudioDuration(blob: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = "metadata";
    const done = (value: number | null) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? audio.duration : null);
    audio.onerror = () => done(null);
    audio.src = url;
  });
}

export const isAudioFile = (file: File) => /^audio\/(mpeg|mp3|wav|x-wav|wave)$/.test(file.type) || /\.(mp3|wav)$/i.test(file.name);
