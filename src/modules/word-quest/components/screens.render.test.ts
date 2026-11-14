// Kiểm tra mọi màn hình render được (không lỗi runtime) với bản lưu thật, và hiển thị đúng nội dung chính.
// Render ra HTML phía server (không chạy effect) — tương tác được kiểm tra ở các test engine.
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CHAPTERS_DATA } from "../data/campaign";
import { SetDictionary } from "../engine/dictionary";
import { applyBattleResult, openTreasure, type BattleReport } from "../engine/progression-engine";
import { translator } from "../i18n";
import { newSave, type SaveData } from "../storage/save-schema";
import { BattleScreen } from "./BattleScreen";
import { CollectionScreen, InventoryScreen, LearningScreen } from "./collection";
import { CampaignMap, MainMenu, ModesScreen, SettingsScreen } from "./menus";
import { DefeatScreen, VictoryScreen } from "./results";
import { WordMaster } from "./WordMaster";

const dict = new SetDictionary(readFileSync(path.resolve(__dirname, "../../../../public/games/word-quest/dictionary/words.txt"), "utf8").split("\n"));
const t = translator("vi");
const noop = () => undefined;
const stats = { words: ["garden", "quiz"], bestWord: "garden", bestDamage: 42, longestWord: "garden", gemsUsed: 1, damageDealt: 80, damageTaken: 12, potionsUsed: 0, crits: 1 };

/** Bản lưu đã qua 2 chương (có vật phẩm, thành tích, từ vựng). */
function progressed(): SaveData {
  let s = newSave("Lan");
  for (const chapter of CHAPTERS_DATA.slice(0, 2)) {
    for (const node of chapter.nodes) {
      s = node.kind === "treasure" ? openTreasure(s, node.id).save : applyBattleResult(s, { won: true, enemy: node.enemy!, stats, potionsLeft: s.inventory.potions, nodeId: node.id }).save;
    }
  }
  return { ...s, learning: { ...s.learning, unknown: ["quiz"] } };
}

// React chèn <!-- --> giữa các đoạn chữ ghép từ nhiều biến: bỏ đi để so sánh nội dung
const html = (el: Parameters<typeof renderToString>[0]) => renderToString(el).split("<!-- -->").join("");

describe("365 Word Quest screens render", () => {
  const fresh = newSave("Lan");
  const save = progressed();

  it("main menu (new and in-progress)", () => {
    expect(html(createElement(MainMenu, { save: fresh, t, onAction: noop }))).toContain("Hành trình mới");
    const h = html(createElement(MainMenu, { save, t, onAction: noop }));
    expect(h).toContain("Tiếp tục");
    expect(h).toContain("2/30 chương");
  });

  it("campaign map shows books, chapters, nodes and locks", () => {
    const h = html(createElement(CampaignMap, { save, t, onBack: noop, onPlay: noop }));
    expect(h).toContain("The Enchanted Realm");
    expect(h).toContain("Dusty Stacks");
    expect(h).toContain("Shelfwarden Golem");
    expect(h).toContain("Chưa mở");
  });

  it("battle screen renders the 4×4 board, both combatants and controls", () => {
    const h = html(
      createElement(BattleScreen, {
        setup: { seed: "render", hero: { name: "Lan", level: 3, maxHp: 82, attack: 12, defense: 3 }, equipped: ["oak-quill", null, null], potions: { health: 2, power: 1, purify: 1 }, enemy: { archetypeId: "dragon", rank: "boss", level: 5 }, rules: ["gemStart"], modeId: "campaign" },
        dict, t, reduced: false, theme: "Dragon Territory", enemyTitle: "Cinderwing", heroExp: { level: 3, exp: 10 }, modeLabel: "Phiêu lưu", onFinish: noop, onQuit: noop,
      }),
    );
    expect(h.match(/aria-pressed=/g)).toHaveLength(16);
    expect(h).toContain("Cinderwing");
    expect(h).toContain("Tấn công");
    expect(h).toContain("Oak Quill");
    expect(h).toContain("Giai đoạn");
  });

  it("victory (with level up, treasure, chapter) and defeat screens", () => {
    const report: BattleReport = { won: true, exp: 120, gold: 40, treasures: ["oak-quill"], potions: { health: 1 }, levelUp: { from: 2, to: 3, potions: { health: 1 } }, chapterCompleted: "ch-01", firstClear: true, achievements: ["first-blood"] };
    const v = html(createElement(VictoryScreen, { report, save, t, enemy: { name: "Gelatinous Monarch", assetId: "slime", rank: "boss" }, words: ["garden"], nextLabel: "Trận tiếp theo", onNext: noop, onMap: noop, onMark: noop, reduced: false }));
    expect(v).toContain("Chiến thắng");
    expect(v).toContain("Lên cấp");
    expect(v).toContain("Oak Quill");
    const d = html(createElement(DefeatScreen, { t, save, enemyName: "Stone Golem", words: [], progressLabel: "2/30", onRetry: noop, onMap: noop, onMark: noop }));
    expect(d).toContain("Thất bại");
    expect(d).toContain("Đánh lại");
  });

  it("inventory, collection, achievements, learning, modes, settings and word master", () => {
    expect(html(createElement(InventoryScreen, { save, t, onBack: noop, onEquip: noop, onBuyPotion: noop, onBuyTreasure: noop, message: null }))).toContain("Leather Cover");
    expect(html(createElement(CollectionScreen, { save, t, onBack: noop }))).toContain("Puddle Slime");
    expect(html(createElement(CollectionScreen, { save, t, onBack: noop, initialTab: "achievements" }))).toContain("Trang đầu tiên");
    expect(html(createElement(LearningScreen, { save, t, onBack: noop, onMark: noop }))).toContain("garden");
    expect(html(createElement(ModesScreen, { save, t, onBack: noop, onStart: noop }))).toContain("Word Master");
    expect(html(createElement(SettingsScreen, { save, t, persistent: true, hasBackup: true, onBack: noop, onChange: noop, onReset: noop, onExport: noop, onImport: noop, onRestore: noop }))).toContain("Quản lý bản lưu");
    expect(html(createElement(WordMaster, { dict, t, best: 0, seed: "x", onFinish: noop, onBack: noop }))).toContain("90s");
  });
});
