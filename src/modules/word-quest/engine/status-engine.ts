// Status engine: MỌI hiệu ứng trạng thái xử lý tập trung tại đây (gây hiệu ứng, kháng, tác động mỗi lượt, hết hạn).
//
//  Hiệu ứng    | Ai gây              | Đối tượng | Tác động                                         | Kết thúc
//  poison      | quái / ngọc Emerald | cả hai    | mất `potency` máu cuối mỗi lượt                  | hết lượt / Purify
//  burn        | quái / ngọc Garnet  | cả hai    | mất `potency` máu cuối mỗi lượt (mạnh, ngắn)    | hết lượt / Purify
//  freeze      | ngọc Sapphire       | quái      | quái mất lượt                                    | sau khi mất lượt
//  stun        | quái / ngọc Crystal | cả hai    | mất lượt                                         | sau khi mất lượt
//  powerDown   | quái                | người chơi| sát thương gây ra −35%                           | hết lượt / Purify
//  powerUp     | Power Potion / Ruby / quái | cả hai | sát thương gây ra +`potency` (mặc định 40%)  | hết lượt
//  weakness    | quái                | người chơi| nhận thêm 30% sát thương                         | hết lượt / Purify
//  lifeLeech   | (kỹ năng drain)     | quái      | hồi máu theo % sát thương gây ra (tính ở enemy-engine) | ngay khi đánh
//  shield      | quái / Diamond      | cả hai    | nhận ít hơn 40% sát thương                        | hết lượt
//  immunity    | quái                | cả hai    | chặn hiệu ứng xấu mới                             | hết lượt
//  regen       | quái / vật phẩm     | cả hai    | hồi `potency` máu cuối mỗi lượt                  | hết lượt
//  Tile Lock / Tile Smash / Plague Tile: hiệu ứng trên ô chữ (word-engine afflictTiles / tickTiles); dùng ô nhiễm độc
//  thì người chơi bị poison (battle-engine).
import type { Combatant, Side, StatusId, StatusInstance } from "../types";

export const NEGATIVE: ReadonlySet<StatusId> = new Set(["poison", "burn", "freeze", "stun", "powerDown", "weakness"]);

export const hasStatus = (c: Pick<Combatant, "statuses">, id: StatusId) => c.statuses.some((s) => s.id === id && s.turns > 0);
export const statusOf = (c: Pick<Combatant, "statuses">, id: StatusId) => c.statuses.find((s) => s.id === id && s.turns > 0);

export type ApplyResult<T extends Combatant> = { target: T; applied: boolean; reason?: "immune" | "resisted" };

/**
 * Gây hiệu ứng lên `target`. Hiệu ứng trùng loại: lấy thời gian và cường độ lớn hơn (không cộng dồn vô hạn).
 * `immunities` gồm miễn nhiễm bẩm sinh (quái) hoặc kháng từ vật phẩm (người chơi).
 */
export function applyStatus<T extends Combatant>(target: T, status: StatusInstance, immunities: Iterable<StatusId> = []): ApplyResult<T> {
  const immune = new Set(immunities);
  if (immune.has(status.id)) return { target, applied: false, reason: "resisted" };
  if (NEGATIVE.has(status.id) && hasStatus(target, "immunity")) return { target, applied: false, reason: "immune" };
  const existing = target.statuses.find((s) => s.id === status.id);
  const statuses = existing
    ? target.statuses.map((s) => (s.id === status.id ? { ...s, turns: Math.max(s.turns, status.turns), potency: Math.max(s.potency, status.potency), source: status.source } : s))
    : [...target.statuses, status];
  return { target: { ...target, statuses }, applied: true };
}

export function removeStatuses<T extends Combatant>(target: T, filter: (s: StatusInstance) => boolean): T {
  return { ...target, statuses: target.statuses.filter((s) => !filter(s)) };
}

/** Purify / Crystal: xoá mọi hiệu ứng xấu. */
export const cleanse = <T extends Combatant>(target: T) => removeStatuses(target, (s) => NEGATIVE.has(s.id));

/** Bên này có bị mất lượt không (stun hoặc freeze)? Trả về hiệu ứng làm mất lượt. */
export const skipsTurn = (c: Combatant): StatusId | null => (hasStatus(c, "stun") ? "stun" : hasStatus(c, "freeze") ? "freeze" : null);

/** Tiêu một lượt mất lượt: hiệu ứng stun/freeze kết thúc ngay sau khi làm mất lượt. */
export function consumeSkip<T extends Combatant>(c: T, id: StatusId): T {
  return { ...c, statuses: c.statuses.map((s) => (s.id === id ? { ...s, turns: s.turns - 1 } : s)).filter((s) => s.turns > 0) };
}

export type TickEvent = { side: Side; status: StatusId; amount: number };

/**
 * Cuối lượt: độc / bỏng gây sát thương, regen hồi máu (cộng `extraRegen` từ vật phẩm), rồi giảm thời gian mọi hiệu ứng
 * (trừ stun / freeze — chúng kết thúc khi làm mất lượt).
 */
export function tickStatuses<T extends Combatant>(c: T, side: Side, extraRegen = 0): { combatant: T; events: TickEvent[] } {
  let hp = c.hp;
  const events: TickEvent[] = [];
  for (const s of c.statuses) {
    if (s.turns <= 0) continue;
    if (s.id === "poison" || s.id === "burn") {
      const amount = Math.min(hp, Math.max(1, Math.round(s.potency)));
      hp -= amount;
      events.push({ side, status: s.id, amount: -amount });
    }
  }
  const regen = (statusOf(c, "regen")?.potency ?? 0) + extraRegen;
  if (regen > 0 && hp > 0) {
    const amount = Math.min(c.maxHp - hp, Math.round(regen));
    if (amount > 0) {
      hp += amount;
      events.push({ side, status: "regen", amount });
    }
  }
  const statuses = c.statuses
    .map((s) => (s.id === "stun" || s.id === "freeze" ? s : { ...s, turns: s.turns - 1 }))
    .filter((s) => s.turns > 0);
  return { combatant: { ...c, hp, statuses }, events };
}
