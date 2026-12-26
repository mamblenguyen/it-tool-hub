import { describe, expect, it } from "vitest";
import { decideSync, saveSummary } from "./cloud-sync";
import { MemoryStorage, SaveManager } from "./save-manager";
import { newSave, type SaveData } from "./save-schema";

const at = (savedAt: string, level = 1): SaveData => ({ ...newSave("Lan"), savedAt, player: { name: "Lan", level, exp: 0, gold: 0 } });
const A = at("2026-12-01T00:00:00.000Z");
const B = at("2026-12-02T00:00:00.000Z");
const C = at("2026-12-03T00:00:00.000Z");

describe("đồng bộ bản lưu giữa các thiết bị", () => {
  it("chưa có bản trên tài khoản: đẩy bản trên máy lên (trừ khi máy cũng chưa chơi gì)", () => {
    expect(decideSync({ local: A, localIsNew: false, cloud: null, synced: null })).toEqual({ action: "keep-local", push: true });
    expect(decideSync({ local: A, localIsNew: true, cloud: null, synced: null })).toEqual({ action: "keep-local", push: false });
  });

  it("máy mới (chơi trên điện thoại rồi mở trên máy tính): lấy bản trên tài khoản", () => {
    expect(decideSync({ local: B, localIsNew: true, cloud: A, synced: null })).toEqual({ action: "use-cloud" });
  });

  it("hai bên trùng nhau: không làm gì", () => {
    expect(decideSync({ local: A, localIsNew: false, cloud: A, synced: null })).toEqual({ action: "keep-local", push: false });
  });

  it("chỉ tài khoản đổi (thiết bị khác vừa chơi): lấy bản trên tài khoản, kể cả khi đồng hồ máy kia chạy chậm", () => {
    expect(decideSync({ local: A, localIsNew: false, cloud: B, synced: A.savedAt })).toEqual({ action: "use-cloud" });
    expect(decideSync({ local: B, localIsNew: false, cloud: A, synced: B.savedAt })).toEqual({ action: "use-cloud" });
  });

  it("chỉ máy này đổi (chơi lúc mất mạng): đẩy bản trên máy lên", () => {
    expect(decideSync({ local: B, localIsNew: false, cloud: A, synced: A.savedAt })).toEqual({ action: "keep-local", push: true });
  });

  it("cả hai cùng đổi, hoặc đã chơi trên hai máy trước khi có đồng bộ: hỏi người chơi", () => {
    expect(decideSync({ local: C, localIsNew: false, cloud: B, synced: A.savedAt })).toEqual({ action: "ask" });
    expect(decideSync({ local: A, localIsNew: false, cloud: B, synced: null })).toEqual({ action: "ask" });
  });

  it("tóm tắt bản lưu để người chơi so sánh", () => {
    const s = at("2026-12-05T00:00:00.000Z", 9);
    s.stats.battles = 40;
    s.campaign.completedNodes = { "n-1": { clears: 1, firstClearedAt: s.savedAt }, "n-2": { clears: 2, firstClearedAt: s.savedAt } };
    expect(saveSummary(s)).toMatchObject({ level: 9, battles: 40, nodes: 2, words: 0, savedAt: s.savedAt });
  });
});

describe("save manager: nhận bản từ tài khoản", () => {
  it("adopt giữ nguyên savedAt và giữ bản trên máy làm bản sao lưu", async () => {
    const storage = new MemoryStorage();
    const m = new SaveManager(storage, "slot:user1");
    const mine = await m.save(at("2026-12-01T00:00:00.000Z", 3));
    const adopted = await m.adopt(at("2026-12-02T00:00:00.000Z", 8));
    expect(adopted.savedAt).toBe("2026-12-02T00:00:00.000Z");
    const reloaded = await new SaveManager(storage, "slot:user1").load();
    expect(reloaded.save).toMatchObject({ savedAt: "2026-12-02T00:00:00.000Z", player: { level: 8 } });
    const restored = await m.restoreBackup();
    expect(restored?.player.level).toBe(mine.player.level);
  });

  it("adopt từ chối bản lưu hỏng, bản trên máy còn nguyên", async () => {
    const storage = new MemoryStorage();
    const m = new SaveManager(storage, "slot:user1");
    await m.save(at("2026-12-01T00:00:00.000Z", 3));
    await expect(m.adopt({ ...at("x"), player: { name: "Lan", level: 0, exp: 0, gold: 0 } })).rejects.toThrow(/không hợp lệ/);
    expect((await m.load()).save.player.level).toBe(3);
  });

  it("nhớ lần đồng bộ gần nhất, riêng từng tài khoản", async () => {
    const storage = new MemoryStorage();
    const a = new SaveManager(storage, "slot:user1");
    expect(await a.getSynced()).toBeNull();
    await a.setSynced("2026-12-02T00:00:00.000Z");
    expect(await new SaveManager(storage, "slot:user1").getSynced()).toBe("2026-12-02T00:00:00.000Z");
    expect(await new SaveManager(storage, "slot:user2").getSynced()).toBeNull();
  });
});
