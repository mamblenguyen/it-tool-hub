"use client";

// Kết nối Battle Engine với React. Đây là NƠI DUY NHẤT hẹn giờ chuyển phase: mỗi phase tự động có đúng một setTimeout,
// gửi ADVANCE kèm `seq` hiện tại (phase đổi / unmount → huỷ hẹn giờ; hẹn giờ cũ gửi tới cũng bị engine bỏ qua).
import { useEffect, useMemo, useReducer, useRef } from "react";
import { audio } from "../audio/audio-manager";
import { createBattleReducer, INTERACTIVE_PHASES, startBattle, TERMINAL_PHASES, type BattlePhase, type BattleSetup, type BattleState } from "../engine/battle-engine";
import type { WordChecker } from "../engine/dictionary";

const DELAY: Record<BattlePhase, number> = {
  PLAYER_TURN: 0,
  VALIDATING_WORD: 250,
  PLAYER_ATTACK: 900,
  ENEMY_TURN: 1000,
  STATUS_UPDATE: 600,
  NEXT_TURN: 200,
  VICTORY: 0,
  DEFEAT: 0,
};

export function useBattle(setup: BattleSetup, dict: WordChecker, reduced: boolean) {
  const reducer = useMemo(() => createBattleReducer(dict), [dict]);
  const [state, dispatch] = useReducer(reducer, setup, (s) => startBattle(s, dict));
  const prev = useRef<BattleState>(state);

  // chuyển phase tự động (một hẹn giờ cho mỗi phase)
  useEffect(() => {
    if (INTERACTIVE_PHASES.has(state.phase) || TERMINAL_PHASES.has(state.phase)) return;
    const timer = setTimeout(() => dispatch({ type: "ADVANCE", seq: state.seq }), Math.round(DELAY[state.phase] * (reduced ? 0.5 : 1)));
    return () => clearTimeout(timer);
  }, [state.phase, state.seq, reduced]);

  // âm thanh theo sự kiện (so với state trước)
  useEffect(() => {
    const before = prev.current;
    prev.current = state;
    if (before === state) return;
    if (state.phase === "PLAYER_ATTACK" && before.phase !== "PLAYER_ATTACK" && state.lastDamage) audio.play(state.lastDamage.critical ? "crit" : "attack");
    if (state.phase === "ENEMY_TURN" && before.phase !== "ENEMY_TURN" && state.lastEnemyAction && !state.lastEnemyAction.skipped && state.lastEnemyAction.damage > 0) audio.play("hurt");
    if (state.hero.hp > before.hero.hp) audio.play("heal");
    if (state.message && state.message !== before.message && state.message.tone === "warn") audio.play("invalid");
    if (state.selection.length > before.selection.length) audio.play("select");
    if (state.selection.length < before.selection.length && state.phase === "PLAYER_TURN" && before.phase === "PLAYER_TURN") audio.play("deselect");
    if (state.phase === "VICTORY" && before.phase !== "VICTORY") audio.play("victory");
    if (state.phase === "DEFEAT" && before.phase !== "DEFEAT") audio.play("defeat");
  }, [state]);

  return [state, dispatch] as const;
}
