// Save manager: đọc / ghi bản lưu qua một storage adapter (IndexedDB trên trình duyệt, bộ nhớ trong test).
//  - Kiểm tra (zod) TRƯỚC khi ghi: dữ liệu không hợp lệ / chưa hoàn chỉnh không bao giờ ghi đè bản lưu tốt.
//  - Sao lưu: trước mỗi lần ghi, bản lưu tốt hiện tại được chép sang khoá "<slot>:backup".
//  - Đọc: bản chính hỏng → khôi phục từ bản sao; cả hai hỏng → bắt đầu mới (và báo cho người chơi).
//  - Migration: bản lưu phiên bản cũ được nâng cấp khi đọc (save-schema.ts) rồi ghi lại.
//  - Ghi tuần tự (hàng đợi) để hai lần lưu liên tiếp không chồng lên nhau.
import { newSave, parseSave, saveSchema, type SaveData } from "./save-schema";

export interface SaveStorage {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

export class MemoryStorage implements SaveStorage {
  readonly data = new Map<string, unknown>();
  async get(key: string) {
    return structuredClone(this.data.get(key));
  }
  async set(key: string, value: unknown) {
    this.data.set(key, structuredClone(value));
  }
  async delete(key: string) {
    this.data.delete(key);
  }
}

export type LoadOutcome = { save: SaveData; source: "main" | "backup" | "new"; warning: string | null; migratedFrom: number | null };

export class SaveManager {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly storage: SaveStorage,
    private readonly slot: string,
  ) {}

  private get mainKey() {
    return `${this.slot}:main`;
  }
  private get backupKey() {
    return `${this.slot}:backup`;
  }

  async load(playerName?: string): Promise<LoadOutcome> {
    const main = await this.storage.get(this.mainKey).catch(() => undefined);
    if (main !== undefined) {
      const parsed = parseSave(main);
      if (parsed.ok) {
        if (parsed.migratedFrom !== null) await this.save(parsed.save);
        return { save: parsed.save, source: "main", warning: null, migratedFrom: parsed.migratedFrom };
      }
      const backup = parseSave(await this.storage.get(this.backupKey).catch(() => undefined));
      if (backup.ok) {
        await this.write(this.mainKey, backup.save);
        return { save: backup.save, source: "backup", warning: `Bản lưu chính bị hỏng (${parsed.error}). Đã khôi phục từ bản sao lưu gần nhất.`, migratedFrom: backup.migratedFrom };
      }
      return { save: newSave(playerName), source: "new", warning: `Bản lưu bị hỏng và không có bản sao dùng được (${parsed.error}). Bắt đầu hành trình mới.`, migratedFrom: null };
    }
    return { save: newSave(playerName), source: "new", warning: null, migratedFrom: null };
  }

  /** Lưu (tự sao lưu bản cũ). Ném lỗi nếu dữ liệu không hợp lệ — bản cũ vẫn nguyên vẹn. */
  save(data: SaveData): Promise<SaveData> {
    const run = async () => {
      const checked = saveSchema.safeParse({ ...data, savedAt: new Date().toISOString() });
      if (!checked.success) throw new Error(`Từ chối lưu dữ liệu không hợp lệ: ${checked.error.issues[0]?.path.join(".")} ${checked.error.issues[0]?.message}`);
      const current = parseSave(await this.storage.get(this.mainKey).catch(() => undefined));
      if (current.ok) await this.write(this.backupKey, current.save);
      await this.write(this.mainKey, checked.data);
      return checked.data;
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private write(key: string, value: SaveData) {
    return this.storage.set(key, value);
  }

  /**
   * Nhận một bản lưu từ nơi khác (bản trên tài khoản) và giữ nguyên savedAt của nó, để lần sau so được là cùng
   * một bản. Bản hiện tại trên máy được giữ làm bản sao (khôi phục được).
   */
  adopt(data: SaveData): Promise<SaveData> {
    const run = async () => {
      const checked = saveSchema.safeParse(data);
      if (!checked.success) throw new Error(`Từ chối bản lưu không hợp lệ: ${checked.error.issues[0]?.path.join(".")} ${checked.error.issues[0]?.message}`);
      const current = parseSave(await this.storage.get(this.mainKey).catch(() => undefined));
      if (current.ok && current.save.savedAt !== checked.data.savedAt) await this.write(this.backupKey, current.save);
      await this.write(this.mainKey, checked.data);
      return checked.data;
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** savedAt của lần đồng bộ với tài khoản thành công gần nhất (null: chưa từng). */
  async getSynced(): Promise<string | null> {
    const v = await this.storage.get(`${this.slot}:synced`).catch(() => undefined);
    return typeof v === "string" ? v : null;
  }

  async setSynced(savedAt: string): Promise<void> {
    await this.storage.set(`${this.slot}:synced`, savedAt).catch(() => undefined);
  }

  /** Bắt đầu lại: bản hiện tại được giữ làm bản sao (khôi phục được một lần). */
  async reset(playerName?: string): Promise<SaveData> {
    return this.save(newSave(playerName));
  }

  async restoreBackup(): Promise<SaveData | null> {
    const backup = parseSave(await this.storage.get(this.backupKey).catch(() => undefined));
    if (!backup.ok) return null;
    return this.save(backup.save);
  }

  async hasBackup(): Promise<boolean> {
    return parseSave(await this.storage.get(this.backupKey).catch(() => undefined)).ok;
  }

  exportJson(save: SaveData): string {
    return JSON.stringify({ game: "365-word-quest", ...save }, null, 2);
  }

  /** Nhập bản lưu từ file JSON (đã kiểm tra + migration). */
  async importJson(text: string): Promise<SaveData> {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new Error("File không phải JSON hợp lệ.");
    }
    if (raw && typeof raw === "object" && "game" in raw) delete (raw as Record<string, unknown>).game;
    const parsed = parseSave(raw);
    if (!parsed.ok) throw new Error(parsed.error);
    return this.save(parsed.save);
  }
}
