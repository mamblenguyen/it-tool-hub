"use client";
// Thư viện ảnh + lịch sử tác vụ của AI Image Studio: lưu trong IndexedDB của trình duyệt (ảnh không rời khỏi máy,
// không tốn dung lượng máy chủ). Tách theo tài khoản: mỗi bản ghi có userId, chỉ đọc / xoá bản ghi của người đang đăng nhập.

export type StudioTool = "generate" | "edit" | "variations" | "background" | "upscale" | "text";
export const TOOL_LABEL: Record<StudioTool, string> = { generate: "Tạo ảnh", edit: "Sửa ảnh", variations: "Biến thể", background: "Xoá nền", upscale: "Phóng to", text: "Sửa chữ" };

export type GalleryItem = {
  id: string;
  userId: string;
  tool: StudioTool;
  createdAt: number;
  blob: Blob;
  thumb: Blob;
  width: number;
  height: number;
  /** cấu hình để "tạo lại" (prompt, seed, steps, model...) */
  params: Record<string, string | number | boolean | null>;
  favorite?: boolean;
};

export type JobStatus = "completed" | "failed" | "cancelled";
export type JobRecord = {
  id: string;
  userId: string;
  tool: StudioTool;
  status: JobStatus;
  startedAt: number;
  durationMs: number;
  summary: string;
  device?: string;
  error?: string;
  outputs: number;
};

const DB = "ai-image-studio";
const VERSION = 1;
const MAX_JOBS = 300;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("images")) db.createObjectStore("images", { keyPath: "id" }).createIndex("byUser", ["userId", "createdAt"]);
      if (!db.objectStoreNames.contains("jobs")) db.createObjectStore("jobs", { keyPath: "id" }).createIndex("byUser", ["userId", "startedAt"]);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Không mở được bộ nhớ trình duyệt (IndexedDB)"));
  });
}

async function tx<T>(store: "images" | "jobs", mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const t = db.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error ?? new Error("Lỗi IndexedDB"));
      t.onabort = () => reject(t.error ?? new Error("Giao dịch IndexedDB bị huỷ (có thể do hết dung lượng)"));
    });
  } finally {
    db.close();
  }
}

const userRange = (userId: string) => IDBKeyRange.bound([userId, 0], [userId, Number.MAX_SAFE_INTEGER]);

export async function listImages(userId: string): Promise<GalleryItem[]> {
  const all = (await tx<GalleryItem[]>("images", "readonly", (s) => s.index("byUser").getAll(userRange(userId)))) ?? [];
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function countImages(userId: string): Promise<number> {
  return (await tx<number>("images", "readonly", (s) => s.index("byUser").count(userRange(userId)))) ?? 0;
}

export async function getImage(userId: string, id: string): Promise<GalleryItem | null> {
  const item = await tx<GalleryItem>("images", "readonly", (s) => s.get(id));
  return item && item.userId === userId ? item : null;
}

export class GalleryFullError extends Error {}

export async function addImage(item: Omit<GalleryItem, "id" | "createdAt">, limit: number): Promise<GalleryItem> {
  if ((await countImages(item.userId)) >= limit) throw new GalleryFullError(`Thư viện đã đủ ${limit} ảnh. Xoá bớt ảnh cũ trong Thư viện rồi lưu lại.`);
  const full: GalleryItem = { ...item, id: crypto.randomUUID(), createdAt: Date.now() };
  await tx("images", "readwrite", (s) => s.put(full));
  return full;
}

export async function updateImage(userId: string, id: string, patch: Partial<Pick<GalleryItem, "favorite">>) {
  const item = await getImage(userId, id);
  if (!item) return;
  await tx("images", "readwrite", (s) => s.put({ ...item, ...patch }));
}

export async function deleteImages(userId: string, ids: readonly string[]) {
  const mine = new Set((await listImages(userId)).map((i) => i.id));
  const allowed = ids.filter((id) => mine.has(id)); // chỉ xoá ảnh của chính mình
  await tx("images", "readwrite", (s) => {
    for (const id of allowed) s.delete(id);
  });
  return allowed.length;
}

export async function addJob(job: Omit<JobRecord, "id">) {
  await tx("jobs", "readwrite", (s) => s.put({ ...job, id: crypto.randomUUID() }));
  const jobs = await listJobs(job.userId);
  if (jobs.length > MAX_JOBS) {
    const old = jobs.slice(MAX_JOBS).map((j) => j.id);
    await tx("jobs", "readwrite", (s) => {
      for (const id of old) s.delete(id);
    });
  }
}

export async function listJobs(userId: string): Promise<JobRecord[]> {
  const all = (await tx<JobRecord[]>("jobs", "readonly", (s) => s.index("byUser").getAll(userRange(userId)))) ?? [];
  return all.sort((a, b) => b.startedAt - a.startedAt);
}

export async function clearJobs(userId: string) {
  const ids = (await listJobs(userId)).map((j) => j.id);
  await tx("jobs", "readwrite", (s) => {
    for (const id of ids) s.delete(id);
  });
}
