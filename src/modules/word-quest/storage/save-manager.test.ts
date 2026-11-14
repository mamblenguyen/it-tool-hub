import { describe, expect, it } from "vitest";
import { MemoryStorage, SaveManager } from "./save-manager";
import { newSave, parseSave, SAVE_VERSION } from "./save-schema";

const manager = (storage = new MemoryStorage()) => ({ storage, m: new SaveManager(storage, "slot:user1") });

describe("save manager", () => {
  it("starts a new game when nothing is saved", async () => {
    const { m } = manager();
    const r = await m.load("Lan");
    expect(r.source).toBe("new");
    expect(r.save.player).toMatchObject({ name: "Lan", level: 1 });
    expect(r.warning).toBeNull();
  });

  it("saves and loads, and survives a reload (new manager on the same storage)", async () => {
    const { storage, m } = manager();
    const save = newSave("Lan");
    save.player.level = 7;
    save.inventory.treasures = ["oak-quill"];
    await m.save(save);
    const reloaded = await new SaveManager(storage, "slot:user1").load();
    expect(reloaded.source).toBe("main");
    expect(reloaded.save.player.level).toBe(7);
    expect(reloaded.save.inventory.treasures).toEqual(["oak-quill"]);
  });

  it("keeps saves of different accounts apart", async () => {
    const storage = new MemoryStorage();
    const a = newSave("A");
    a.player.level = 9;
    await new SaveManager(storage, "slot:a").save(a);
    expect((await new SaveManager(storage, "slot:b").load()).source).toBe("new");
  });

  it("backs up the previous good save on every write", async () => {
    const { m } = manager();
    const one = newSave();
    one.player.gold = 100;
    await m.save(one);
    expect(await m.hasBackup()).toBe(false);
    await m.save({ ...one, player: { ...one.player, gold: 200 } });
    expect(await m.hasBackup()).toBe(true);
    const restored = await m.restoreBackup();
    expect(restored?.player.gold).toBe(100);
  });

  it("refuses to overwrite a valid save with incomplete data", async () => {
    const { m } = manager();
    const good = newSave();
    good.player.level = 4;
    await m.save(good);
    const broken = { ...good, player: { ...good.player, level: -3 } };
    await expect(m.save(broken)).rejects.toThrow(/không hợp lệ/);
    expect((await m.load()).save.player.level).toBe(4);
  });

  it("recovers from a corrupted main save using the backup", async () => {
    const { storage, m } = manager();
    const good = newSave();
    good.player.level = 5;
    await m.save(good);
    await m.save({ ...good, player: { ...good.player, level: 6 } });
    storage.data.set("slot:user1:main", { version: SAVE_VERSION, player: "garbage" });
    const r = await m.load();
    expect(r.source).toBe("backup");
    expect(r.save.player.level).toBe(5);
    expect(r.warning).toMatch(/khôi phục/);
  });

  it("starts fresh (with a warning) when both copies are corrupted", async () => {
    const { storage, m } = manager();
    storage.data.set("slot:user1:main", "not json at all");
    storage.data.set("slot:user1:backup", { version: 99 });
    const r = await m.load();
    expect(r.source).toBe("new");
    expect(r.warning).toMatch(/hỏng/);
  });

  it("migrates a v1 save to the current version and writes it back", async () => {
    const { storage, m } = manager();
    const v1 = { ...newSave("Old"), version: 1, learning: { seen: ["cat", "garden"], unknown: ["garden"] } } as Record<string, unknown>;
    delete v1.modes;
    storage.data.set("slot:user1:main", v1);
    const r = await m.load();
    expect(r.migratedFrom).toBe(1);
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(Object.keys(r.save.learning.words).sort()).toEqual(["cat", "garden"]);
    expect(r.save.learning.unknown).toEqual(["garden"]);
    expect(r.save.modes.arenaWins).toBe(0);
    expect((storage.data.get("slot:user1:main") as { version: number }).version).toBe(SAVE_VERSION);
  });

  it("rejects saves from a newer game version or without a version", () => {
    expect(parseSave({ ...newSave(), version: SAVE_VERSION + 1 }).ok).toBe(false);
    expect(parseSave({ player: {} }).ok).toBe(false);
    expect(parseSave(null).ok).toBe(false);
  });

  it("reset starts over but keeps the old save as a backup", async () => {
    const { m } = manager();
    const s = newSave();
    s.player.level = 12;
    await m.save(s);
    const fresh = await m.reset("Lan");
    expect(fresh.player.level).toBe(1);
    expect((await m.restoreBackup())?.player.level).toBe(12);
  });

  it("exports and imports a save file", async () => {
    const { m } = manager();
    const s = newSave("Lan");
    s.player.gold = 321;
    const json = m.exportJson(s);
    const other = manager().m;
    const imported = await other.importJson(json);
    expect(imported.player.gold).toBe(321);
    await expect(other.importJson("{nope")).rejects.toThrow(/JSON/);
  });
});
