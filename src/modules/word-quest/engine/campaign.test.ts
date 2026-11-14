import { describe, expect, it } from "vitest";
import { ENEMY_BY_ID } from "../data/enemies";
import { BOOKS, CHAPTERS_DATA } from "../data/campaign";
import { TREASURE_BY_ID, TREASURES } from "../data/treasures";
import { MemoryStorage, SaveManager } from "../storage/save-manager";
import { newSave, type SaveData } from "../storage/save-schema";
import type { BattleStats } from "./battle-engine";
import { isChapterCompleted, isChapterUnlocked, isNodeUnlocked } from "./campaign-engine";
import { applyBattleResult, equip, grantExp, openTreasure } from "./progression-engine";

const stats: BattleStats = { words: ["garden"], bestWord: "garden", bestDamage: 40, longestWord: "garden", gemsUsed: 0, damageDealt: 40, damageTaken: 10, potionsUsed: 0, crits: 0 };

/** Thắng (hoặc mở rương) một trận chiến dịch. */
function clear(save: SaveData, nodeId: string) {
  const node = CHAPTERS_DATA.flatMap((c) => c.nodes).find((n) => n.id === nodeId)!;
  if (node.kind === "treasure") {
    const r = openTreasure(save, nodeId);
    return { save: r.save, report: r.report! };
  }
  return applyBattleResult(save, { won: true, enemy: node.enemy!, stats, potionsLeft: save.inventory.potions, nodeId });
}
function clearChapter(save: SaveData, index: number) {
  let s = save;
  for (const n of CHAPTERS_DATA[index - 1].nodes) s = clear(s, n.id).save;
  return s;
}

describe("campaign content", () => {
  it("has 3 books × 10 chapters, every chapter playable with real battles and a boss at the end", () => {
    expect(BOOKS).toHaveLength(3);
    expect(CHAPTERS_DATA).toHaveLength(30);
    for (const book of BOOKS) expect(CHAPTERS_DATA.filter((c) => c.bookId === book.id)).toHaveLength(10);
    for (const c of CHAPTERS_DATA) {
      expect(c.nodes.length, c.id).toBeGreaterThanOrEqual(4);
      expect(c.nodes[c.nodes.length - 1].kind, c.id).toBe("boss");
      expect(c.nodes.filter((n) => n.kind !== "treasure").length).toBeGreaterThanOrEqual(3);
      for (const n of c.nodes) if (n.enemy) expect(ENEMY_BY_ID[n.enemy.archetypeId], `${n.id}`).toBeDefined();
    }
    // chương khác nhau thật (không dùng chung một mẫu)
    expect(new Set(CHAPTERS_DATA.map((c) => c.nodes.map((n) => n.enemy?.archetypeId ?? "T").join())).size).toBeGreaterThan(20);
    expect(new Set(CHAPTERS_DATA.map((c) => c.name)).size).toBe(30);
  });

  it("every treasure is obtainable exactly where its description says", () => {
    const rewarded = CHAPTERS_DATA.flatMap((c) => c.nodes.flatMap((n) => n.reward.treasureIds));
    for (const t of TREASURES.filter((x) => !x.unlock.startsWith("Cửa hàng"))) expect(rewarded, t.id).toContain(t.id);
    expect(new Set(rewarded).size).toBe(rewarded.length);
    for (const id of rewarded) expect(TREASURE_BY_ID[id]).toBeDefined();
  });
});

describe("campaign progression", () => {
  it("unlocks chapters in order and never the wrong one", () => {
    let s = newSave();
    expect(isChapterUnlocked(s, CHAPTERS_DATA[0])).toBe(true);
    expect(isChapterUnlocked(s, CHAPTERS_DATA[1])).toBe(false);
    expect(isNodeUnlocked(s, CHAPTERS_DATA[0].nodes[1])).toBe(false);
    s = clear(s, CHAPTERS_DATA[0].nodes[0].id).save;
    expect(isNodeUnlocked(s, CHAPTERS_DATA[0].nodes[1])).toBe(true);
    expect(isChapterUnlocked(s, CHAPTERS_DATA[1])).toBe(false);
    s = clearChapter(s, 1);
    expect(isChapterCompleted(s, CHAPTERS_DATA[0])).toBe(true);
    expect(isChapterUnlocked(s, CHAPTERS_DATA[1])).toBe(true);
    expect(isChapterUnlocked(s, CHAPTERS_DATA[2])).toBe(false);
  });

  it("does not reward a battle that is still locked", () => {
    const s = newSave();
    const locked = CHAPTERS_DATA[4].nodes[0];
    const r = applyBattleResult(s, { won: true, enemy: locked.enemy!, stats, potionsLeft: s.inventory.potions, nodeId: locked.id });
    expect(r.save.campaign.completedNodes[locked.id]).toBeUndefined();
    expect(r.report.firstClear).toBe(false);
  });

  it("completing a chapter grants its reward once, auto-equips it and moves to the next chapter", () => {
    let s = newSave();
    const nodes = CHAPTERS_DATA[0].nodes;
    for (const n of nodes.slice(0, -1)) s = clear(s, n.id).save;
    const final = clear(s, nodes[nodes.length - 1].id);
    expect(final.report.chapterCompleted).toBe("ch-01");
    expect(final.report.treasures).toEqual(["oak-quill"]);
    expect(final.save.inventory.equipped[0]).toBe("oak-quill");
    expect(final.save.campaign.currentChapterId).toBe("ch-02");
  });

  it("never repeats rewards — not on replay, not after reloading the save", async () => {
    let s = clearChapter(newSave(), 1);
    const storage = new MemoryStorage();
    const m = new SaveManager(storage, "slot:x");
    await m.save(s);
    s = (await new SaveManager(storage, "slot:x").load()).save; // tải lại trang
    const boss = CHAPTERS_DATA[0].nodes[CHAPTERS_DATA[0].nodes.length - 1];
    const replay = clear(s, boss.id);
    expect(replay.report.firstClear).toBe(false);
    expect(replay.report.treasures).toEqual([]);
    expect(replay.report.chapterCompleted).toBeNull();
    expect(replay.save.inventory.treasures.filter((t) => t === "oak-quill")).toHaveLength(1);
    expect(replay.report.exp).toBeLessThan(clear(newSave(), CHAPTERS_DATA[0].nodes[0].id).report.exp * 100); // vẫn có EXP (giảm)
    // rương chỉ mở một lần
    let s2 = clearChapter(s, 2);
    const chest = CHAPTERS_DATA[1].nodes.find((n) => n.kind === "treasure")!;
    expect(s2.inventory.treasures).toContain("leather-cover");
    expect(openTreasure(s2, chest.id).report).toBeNull();
    s2 = clear(s2, CHAPTERS_DATA[1].nodes[0].id).save;
    expect(s2.inventory.treasures.filter((t) => t === "leather-cover")).toHaveLength(1);
  });

  it("levels up with EXP, grants potions, and equips treasures in 3 slots", () => {
    const r = grantExp(newSave(), 10_000);
    expect(r.levelUp!.to).toBeGreaterThan(5);
    expect(r.save.inventory.potions.health).toBeGreaterThan(newSave().inventory.potions.health);
    let s = { ...newSave(), inventory: { ...newSave().inventory, treasures: ["oak-quill", "leather-cover", "dewdrop-charm", "vowel-bell"] } };
    s = equip(equip(equip(equip(s, 0, "oak-quill"), 1, "leather-cover"), 2, "dewdrop-charm"), 0, "dewdrop-charm");
    expect(s.inventory.equipped).toEqual(["dewdrop-charm", "leather-cover", "oak-quill"]); // đổi chỗ, không trùng
    expect(equip(s, 1, "not-owned").inventory.equipped).toEqual(s.inventory.equipped);
  });

  it("losing gives no reward and no progress", () => {
    const s = newSave();
    const node = CHAPTERS_DATA[0].nodes[0];
    const r = applyBattleResult(s, { won: false, enemy: node.enemy!, stats, potionsLeft: s.inventory.potions, nodeId: node.id });
    expect(r.report.exp).toBe(0);
    expect(r.save.campaign.completedNodes[node.id]).toBeUndefined();
    expect(r.save.stats.losses).toBe(1);
  });
});
