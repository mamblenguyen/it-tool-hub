// Adapter IndexedDB cho SaveManager (trình duyệt). Database "word-quest", object store "saves" (key → bản lưu).
import { MemoryStorage, type SaveStorage } from "./save-manager";

const DB_NAME = "word-quest";
const STORE = "saves";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Không mở được IndexedDB"));
    request.onblocked = () => reject(new Error("IndexedDB đang bị một tab khác chặn"));
  });
}

export class IndexedDbStorage implements SaveStorage {
  private db: Promise<IDBDatabase> | null = null;

  private connection() {
    this.db ??= openDb().catch((e) => {
      this.db = null;
      throw e;
    });
    return this.db;
  }

  private async run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.connection();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      let result: T;
      request.onsuccess = () => (result = request.result);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error ?? request.error);
      tx.onabort = () => reject(tx.error ?? new Error("Giao dịch IndexedDB bị huỷ"));
    });
  }

  get(key: string) {
    return this.run("readonly", (s) => s.get(key));
  }
  async set(key: string, value: unknown) {
    await this.run("readwrite", (s) => s.put(value, key));
  }
  async delete(key: string) {
    await this.run("readwrite", (s) => s.delete(key));
  }
}

/** IndexedDB nếu trình duyệt cho phép, nếu không (ẩn danh / bị chặn) dùng bộ nhớ tạm và báo cho người chơi. */
export async function createBrowserStorage(): Promise<{ storage: SaveStorage; persistent: boolean }> {
  if (typeof indexedDB === "undefined") return { storage: new MemoryStorage(), persistent: false };
  const storage = new IndexedDbStorage();
  try {
    await storage.get("__probe__");
    return { storage, persistent: true };
  } catch {
    return { storage: new MemoryStorage(), persistent: false };
  }
}
