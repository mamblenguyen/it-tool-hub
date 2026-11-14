import { describe, expect, it } from "vitest";
import { HERO } from "../config";
import { simulateCampaign } from "./balance";

// Mô phỏng "người chơi trung bình" (từ 4–5 chữ, tự trang bị vật phẩm nhận được) đi hết chiến dịch.
// Giữ cho game không quá dễ / không kẹt khi thay đổi thông số ở config.ts.
const { nodes, finalLevel } = simulateCampaign();
const of = (kind: string) => nodes.filter((n) => n.kind === kind);

describe("campaign balance (simulation)", () => {
  it("the hero's level follows the enemies: never far behind, never far ahead", () => {
    for (const n of nodes) {
      expect(n.heroLevel, n.nodeId).toBeGreaterThanOrEqual(n.enemyLevel - 1);
      expect(n.heroLevel, n.nodeId).toBeLessThanOrEqual(n.enemyLevel + 5);
    }
    expect(finalLevel).toBeLessThan(HERO.maxLevel);
  });

  it("normal battles are short and safe", () => {
    for (const n of of("battle")) {
      expect(n.turnsToKill, n.nodeId).toBeLessThanOrEqual(6);
      expect(n.ratio, n.nodeId).toBeLessThan(0.6);
    }
  });

  it("elites are harder but winnable without potions", () => {
    for (const n of of("elite")) {
      expect(n.turnsToKill, n.nodeId).toBeGreaterThanOrEqual(2);
      expect(n.ratio, n.nodeId).toBeLessThan(0.9);
    }
  });

  it("bosses are real fights, winnable with at most two health potions", () => {
    const bosses = of("boss");
    expect(bosses).toHaveLength(30);
    for (const n of bosses) {
      expect(n.turnsToKill, n.nodeId).toBeGreaterThanOrEqual(3);
      expect(n.turnsToKill, n.nodeId).toBeLessThanOrEqual(12);
      expect(n.ratio, n.nodeId).toBeLessThan(1.6); // 2 bình Health Potion = +80% máu
    }
    const avgTurns = bosses.reduce((s, n) => s + n.turnsToKill, 0) / bosses.length;
    expect(avgTurns).toBeGreaterThanOrEqual(5);
    expect(bosses.some((n) => n.ratio > 0.8)).toBe(true);
  });
});
