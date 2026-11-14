import { describe, expect, it } from "vitest";
import { ENEMIES } from "../data/enemies";
import type { Combatant } from "../types";
import { afterAction, chooseSkill, enemyStats, makeEnemy, updatePhase } from "./enemy-engine";

const hero = (hp = 100, statuses: Combatant["statuses"] = []): Combatant => ({ maxHp: 100, hp, attack: 10, defense: 2, statuses });

describe("enemy engine", () => {
  it("has 10 original enemies, each with its own skills, behaviour, weaknesses and 3 boss phases", () => {
    expect(ENEMIES.map((e) => e.id)).toEqual(["slime", "goblin", "golem", "witch", "icebeast", "mimic", "guardian", "dragon", "shadowking", "finalguardian"]);
    for (const e of ENEMIES) {
      expect(e.skills.length).toBeGreaterThanOrEqual(4);
      expect(e.weaknesses.length).toBeGreaterThan(0);
      expect(e.bossPhases).toHaveLength(3);
      // mọi kỹ năng được nhắc tới trong AI đều tồn tại
      const used = [e.behavior, e.eliteBehavior, ...e.bossPhases.map((p) => p.behavior)].flatMap((b) => [...b.rotation, ...b.rules.map((r) => r.use)]);
      for (const id of [...used, ...e.bossPhases.map((p) => p.onEnter).filter(Boolean)]) expect(e.skills.some((s) => s.id === id), `${e.id}.${id}`).toBe(true);
    }
    // không có hai loại quái dùng cùng một vòng xoay kỹ năng
    expect(new Set(ENEMIES.map((e) => e.behavior.rotation.join(","))).size).toBe(ENEMIES.length);
  });

  it("scales stats with level and rank", () => {
    const golem = ENEMIES.find((e) => e.id === "golem")!;
    const l1 = enemyStats(golem, "normal", 1);
    const l10 = enemyStats(golem, "normal", 10);
    const boss = enemyStats(golem, "boss", 10);
    expect(l10.maxHp).toBeGreaterThan(l1.maxHp);
    expect(boss.maxHp).toBeGreaterThan(l10.maxHp * 2.5);
    expect(boss.attack).toBeGreaterThan(l10.attack);
  });

  it("AI is deterministic and follows its rotation", () => {
    let slime = makeEnemy("slime", "normal", 1);
    const seq: string[] = [];
    for (let turn = 1; turn <= 6; turn++) {
      const skill = chooseSkill(slime, { turn, hero: hero() });
      seq.push(skill.id);
      slime = afterAction(slime, skill);
    }
    expect(seq).toEqual(["tackle", "tackle", "ooze", "tackle", "tackle", "ooze"]);
    expect(chooseSkill(makeEnemy("slime", "normal", 1), { turn: 1, hero: hero() })).toEqual(chooseSkill(makeEnemy("slime", "normal", 1), { turn: 1, hero: hero() }));
  });

  it("priority rules fire on their condition and respect cooldowns", () => {
    let slime = { ...makeEnemy("slime", "normal", 1), hp: 10 };
    const first = chooseSkill(slime, { turn: 1, hero: hero() });
    expect(first.id).toBe("mend");
    slime = afterAction(slime, first);
    expect(chooseSkill(slime, { turn: 2, hero: hero() }).id).not.toBe("mend"); // đang hồi chiêu
    const goblin = makeEnemy("goblin", "normal", 1);
    expect(chooseSkill(goblin, { turn: 1, hero: hero(90) }).id).toBe("taunt"); // chế giễu khi bạn còn khoẻ
    expect(chooseSkill(goblin, { turn: 1, hero: hero(40) }).id).toBe("stab");
    const mimic = makeEnemy("mimic", "normal", 1);
    expect(chooseSkill(mimic, { turn: 1, hero: hero() }).id).toBe("ambush"); // đớp bất ngờ ở lượt đầu
    expect(chooseSkill(mimic, { turn: 2, hero: hero() }).id).not.toBe("ambush");
  });

  it("elite enemies use a different behaviour", () => {
    const normal = makeEnemy("golem", "normal", 3);
    const elite = makeEnemy("golem", "elite", 3);
    const pick = (e: typeof normal) => [1, 2, 3].map(() => {
      const s = chooseSkill(e, { turn: 1, hero: hero() });
      e = afterAction(e, s);
      return s.id;
    });
    expect(pick(normal)).toEqual(["rumble", "rumble", "boulder"]);
    expect(pick(elite)).toEqual(["rumble", "quake", "boulder"]);
  });

  it("bosses change phase at HP thresholds, with their own skill and behaviour per phase", () => {
    const boss = makeEnemy("golem", "boss", 5);
    expect(updatePhase(boss).entered).toBeNull();
    const hurt = updatePhase({ ...boss, hp: Math.floor(boss.maxHp * 0.5) });
    expect(hurt.entered?.name).toBe("Rạn nứt");
    expect(hurt.entered?.onEnter).toBe("harden");
    expect(hurt.enemy.phaseIndex).toBe(1);
    expect(hurt.enemy.defense).toBe(boss.defense + 2);
    // tụt thẳng xuống dưới 30% → nhảy tới phase 3
    const dying = updatePhase({ ...boss, hp: Math.floor(boss.maxHp * 0.2) });
    expect(dying.entered?.name).toBe("Sụp đổ");
    expect(chooseSkill(dying.enemy, { turn: 1, hero: hero() }).id).toBe("avalanche");
    // phase không lặp lại
    expect(updatePhase(dying.enemy).entered).toBeNull();
  });
});
