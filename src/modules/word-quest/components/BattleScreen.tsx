"use client";

// Màn hình chiến đấu: chỉ HIỂN THỊ state của Battle Engine và gửi hành động. Không có luật chiến đấu nào ở đây.
import { useEffect, useRef } from "react";
import { audio } from "../audio/audio-manager";
import { expToNext } from "../config";
import { GEMS } from "../data/gems";
import { TREASURE_BY_ID } from "../data/treasures";
import { TERMINAL_PHASES, type BattleSetup, type BattleState } from "../engine/battle-engine";
import type { WordChecker } from "../engine/dictionary";
import { currentPhase } from "../engine/enemy-engine";
import { letterCount, selectedTiles } from "../engine/word-engine";
import type { StringKey } from "../i18n";
import type { LetterTile, PotionId } from "../types";
import { EnemyArt, GemIcon, HeroArt, PotionIcon, ThemeBackdrop, TreasureIcon } from "./art";
import { Bar, cx, GameButton, StatusChips } from "./ui";
import { useBattle } from "./useBattle";
import css from "./word-quest.module.css";

type Props = {
  setup: BattleSetup;
  dict: WordChecker;
  t: (k: StringKey) => string;
  reduced: boolean;
  theme: string;
  enemyTitle: string;
  heroExp: { level: number; exp: number };
  modeLabel: string;
  onFinish: (state: BattleState) => void;
  onQuit: () => void;
};

const TIER_CLASS = { bronze: "", silver: css.tileSilver, gold: css.tileGold, special: css.tileSpecial };
const POTION_NAME: Record<PotionId, string> = { health: "Health", power: "Power", purify: "Purify" };

function Tile({ tile, order, disabled, onClick }: { tile: LetterTile; order: number; disabled: boolean; onClick: () => void }) {
  const selected = order >= 0;
  const unusable = tile.locked || tile.damaged;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={`${tile.letter.toUpperCase()}${tile.gem ? ` (${GEMS[tile.gem].name})` : ""}${tile.locked ? " — bị khoá" : tile.damaged ? " — bị vỡ" : tile.effects.includes("plague") ? " — nhiễm độc" : ""}`}
      className={cx(
        css.tile,
        TIER_CLASS[tile.tier],
        "relative grid aspect-square place-items-center rounded-xl border-2 font-serif text-2xl font-black text-[#3b2a14] transition sm:text-3xl",
        selected ? "translate-y-1 border-[#7a4fd1] opacity-40" : "border-[#8a6a3a] hover:-translate-y-0.5",
        tile.gem && !selected && css.glow,
        unusable && "cursor-not-allowed grayscale",
        tile.effects.includes("plague") && "ring-2 ring-lime-500",
      )}
    >
      <span>{tile.letter === "qu" ? "Qu" : tile.letter.toUpperCase()}</span>
      <span className="absolute bottom-0.5 right-1 text-[9px] font-bold opacity-60">{tile.baseValue}</span>
      {tile.gem && <GemIcon gem={tile.gem} className="absolute left-1 top-1 h-4 w-4" />}
      {tile.locked && <span className="absolute inset-0 grid place-items-center rounded-xl bg-sky-900/45 text-xs font-bold text-white">KHOÁ {tile.effectTurns}</span>}
      {tile.damaged && (
        <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-hidden>
          <path d="M8 4 L18 16 L12 22 L24 30 L20 38 M30 6 L24 16 L32 24" stroke="#3b2a14" strokeWidth="2" fill="none" />
        </svg>
      )}
      {tile.effects.includes("plague") && <span className="absolute right-1 top-0.5 text-[9px] font-black text-lime-700">ĐỘC</span>}
      {selected && <span className="absolute -top-2 -left-2 grid h-5 w-5 place-items-center rounded-full bg-[#7a4fd1] text-[10px] font-bold text-white">{order + 1}</span>}
    </button>
  );
}

export function BattleScreen({ setup, dict, t, reduced, theme, enemyTitle, heroExp, modeLabel, onFinish, onQuit }: Props) {
  const [state, dispatch] = useBattle(setup, dict, reduced);
  const finished = useRef(false);
  const playerTurn = state.phase === "PLAYER_TURN";
  const tiles = selectedTiles(state.board, state.selection);
  const word = tiles.map((x) => (x.letter === "qu" ? "QU" : x.letter.toUpperCase())).join("");
  const phase = currentPhase(state.enemy);

  // kết thúc trận → báo cho màn hình cha (sau khi người chơi kịp thấy kết quả)
  useEffect(() => {
    if (!TERMINAL_PHASES.has(state.phase) || finished.current) return;
    finished.current = true;
    const timer = setTimeout(() => onFinish(state), reduced ? 500 : 1300);
    return () => clearTimeout(timer);
  }, [state, onFinish, reduced]);

  // bàn phím: gõ chữ để chọn ô, Backspace bỏ ô cuối, Enter tấn công, Esc xoá
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = stateRef.current;
      if (s.phase !== "PLAYER_TURN" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.key === "Enter") {
        e.preventDefault();
        dispatch({ type: "SUBMIT" });
      } else if (e.key === "Escape") {
        dispatch({ type: "CLEAR" });
      } else if (e.key === "Backspace") {
        e.preventDefault();
        const last = s.selection[s.selection.length - 1];
        if (last) dispatch({ type: "TOGGLE_TILE", tileId: last });
      } else if (/^[a-z]$/i.test(e.key)) {
        const letter = e.key.toLowerCase() === "q" ? "qu" : e.key.toLowerCase();
        const tile = s.board.find((x) => x.letter === letter && !s.selection.includes(x.id) && !x.locked && !x.damaged);
        if (tile) dispatch({ type: "TOGGLE_TILE", tileId: tile.id });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch]);

  const heroHit = state.phase === "ENEMY_TURN" && state.lastEnemyAction && !state.lastEnemyAction.skipped && state.lastEnemyAction.damage > 0;
  const enemyHit = state.phase === "PLAYER_ATTACK" && state.lastDamage;

  return (
    <div className={cx("relative overflow-hidden rounded-3xl border-4 border-[#5a3d1c] shadow-2xl", reduced && css.reduced)}>
      <ThemeBackdrop theme={theme} className="absolute inset-0 h-full w-full" />
      <div className="relative space-y-3 p-3 sm:p-5">
        {/* thanh trên */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#fff3d6]">
          <span className="rounded-full bg-black/40 px-3 py-1 font-bold">{modeLabel}</span>
          <span className="rounded-full bg-black/40 px-3 py-1">Lượt {state.turn}</span>
          <button type="button" onClick={onQuit} className="ml-auto rounded-full bg-black/40 px-3 py-1 hover:bg-black/60">
            Bỏ trận
          </button>
        </div>

        {/* hai bên */}
        <div className="grid grid-cols-2 gap-2 sm:gap-6">
          <div className="space-y-1.5 rounded-2xl bg-black/35 p-2 sm:p-3">
            <div className="relative mx-auto h-24 w-24 sm:h-36 sm:w-36">
              <div className={cx(css.idle, state.phase === "PLAYER_ATTACK" && css.lunge, heroHit && css.hit)}>
                <HeroArt className="h-full w-full" title={state.hero.name} />
              </div>
              {heroHit && (
                <span key={`h${state.seq}`} className={cx(css.float, "absolute left-1/2 top-0 -translate-x-1/2 text-2xl font-black text-red-400 drop-shadow")}>
                  −{state.lastEnemyAction!.damage}
                </span>
              )}
            </div>
            <p className="truncate text-center text-sm font-bold text-[#fff3d6]">
              {state.hero.name} · {t("level")} {state.hero.level}
            </p>
            <Bar value={state.hero.hp} max={state.hero.maxHp} color="linear-gradient(90deg,#e5484d,#ff8a7a)" label={`HP ${state.hero.hp}/${state.hero.maxHp}`} />
            <Bar value={heroExp.exp} max={expToNext(heroExp.level)} color="linear-gradient(90deg,#7a4fd1,#b49cf0)" label={`EXP ${heroExp.exp}/${expToNext(heroExp.level)}`} className="h-3" />
            <StatusChips statuses={state.hero.statuses} />
          </div>

          <div className="space-y-1.5 rounded-2xl bg-black/35 p-2 sm:p-3">
            <div className="relative mx-auto h-24 w-24 sm:h-36 sm:w-36">
              <div className={cx(css.idle, enemyHit && css.hit, state.phase === "ENEMY_TURN" && !state.lastEnemyAction?.skipped && css.lungeLeft, state.phase === "VICTORY" && "opacity-30 grayscale transition duration-700")}>
                <EnemyArt assetId={state.enemy.assetId} rank={state.enemy.rank} className="h-full w-full" title={enemyTitle} />
              </div>
              {enemyHit && (
                <span key={`e${state.seq}`} className={cx(css.float, "absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap text-2xl font-black drop-shadow", state.lastDamage!.critical ? "text-amber-300" : "text-white")}>
                  −{state.lastDamage!.finalDamage}
                  {state.lastDamage!.critical ? "!" : ""}
                </span>
              )}
            </div>
            <p className="truncate text-center text-sm font-bold text-[#fff3d6]">
              {enemyTitle} · {t("level")} {state.enemy.level}
            </p>
            <Bar value={state.enemy.hp} max={state.enemy.maxHp} color={state.enemy.rank === "boss" ? "linear-gradient(90deg,#c01c28,#f5c211)" : "linear-gradient(90deg,#26a269,#8ff0a4)"} label={`HP ${state.enemy.hp}/${state.enemy.maxHp}`} />
            {phase && <p className="text-center text-[11px] font-bold text-amber-200">Giai đoạn: {phase.name}</p>}
            <p className="text-center text-[10px] text-[#f2e3c2]/80">
              Yếu: {state.enemy.weaknesses.join(", ") || "—"} · Kháng: {state.enemy.resistances.join(", ") || "—"}
            </p>
            <StatusChips statuses={state.enemy.statuses} />
          </div>
        </div>

        {/* từ đang ghép */}
        <div className="flex min-h-14 flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-[#b08a4a] bg-[#2b1d12]/80 px-3 py-2 text-center">
          {word ? (
            <span className="font-serif text-3xl font-black tracking-[0.15em] text-[#ffe9a8]">{word}</span>
          ) : (
            <span className="text-sm text-[#f2e3c2]/70">{playerTurn ? t("selectLetters") : state.phase === "ENEMY_TURN" ? t("enemyTurn") : "…"}</span>
          )}
          {word && <span className="text-xs text-[#f2e3c2]/70">{letterCount(tiles)} chữ</span>}
        </div>
        {state.message && <p className={cx("rounded-xl px-3 py-1.5 text-center text-sm font-bold", state.message.tone === "warn" ? cx("bg-red-900/70 text-red-100", css.shake) : "bg-sky-900/70 text-sky-100")}>{state.message.text}</p>}

        <div className="grid gap-3 lg:grid-cols-[minmax(0,26rem)_1fr]">
          {/* bảng chữ + nút */}
          <div className="space-y-3">
            <div className="mx-auto grid w-full max-w-[26rem] grid-cols-4 gap-2 rounded-2xl bg-[#3b2a14]/80 p-2.5">
              {state.board.map((tile) => (
                <Tile key={tile.id} tile={tile} order={state.selection.indexOf(tile.id)} disabled={!playerTurn} onClick={() => dispatch({ type: "TOGGLE_TILE", tileId: tile.id })} />
              ))}
            </div>
            <div className="mx-auto grid max-w-[26rem] grid-cols-4 gap-2">
              <GameButton tone="gold" className="col-span-2" disabled={!playerTurn || state.selection.length === 0} onClick={() => dispatch({ type: "SUBMIT" })}>
                ⚔ {t("attack")}
              </GameButton>
              <GameButton tone="ghost" disabled={!playerTurn || state.selection.length === 0} onClick={() => dispatch({ type: "CLEAR" })}>
                {t("clear")}
              </GameButton>
              <GameButton tone="ghost" disabled={!playerTurn || state.rules.includes("noScramble")} onClick={() => { audio.play("scramble"); dispatch({ type: "SCRAMBLE" }); }} title="Xáo bảng — mất lượt">
                {t("scramble")}
              </GameButton>
            </div>
            {state.hintsLeft > 0 && (
              <div className="mx-auto max-w-[26rem]">
                <GameButton tone="ghost" className="w-full" disabled={!playerTurn} onClick={() => dispatch({ type: "HINT" })}>
                  {t("hint")} ({state.hintsLeft})
                </GameButton>
              </div>
            )}
          </div>

          {/* túi đồ + nhật ký */}
          <div className="space-y-3">
            <div className="rounded-2xl bg-black/35 p-3">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#f2e3c2]">{t("potions")}</p>
              <div className="grid grid-cols-3 gap-2">
                {(["health", "power", "purify"] as PotionId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    disabled={!playerTurn || (state.potions[id] ?? 0) <= 0}
                    onClick={() => { audio.play("potion"); dispatch({ type: "USE_POTION", potion: id }); }}
                    className="flex items-center gap-1.5 rounded-xl border-2 border-[#b08a4a] bg-[#fff8e6]/90 px-2 py-1.5 text-xs font-bold text-[#3b2a14] disabled:opacity-40"
                  >
                    <PotionIcon potion={id} className="h-6 w-6 shrink-0" />
                    <span className="truncate">{POTION_NAME[id]}</span>
                    <span className="ml-auto">×{state.potions[id] ?? 0}</span>
                  </button>
                ))}
              </div>
              <p className="mb-2 mt-3 text-xs font-bold uppercase tracking-wider text-[#f2e3c2]">{t("treasures")}</p>
              <div className="grid grid-cols-3 gap-2">
                {state.equipped.map((id, i) => {
                  const tr = id ? TREASURE_BY_ID[id] : null;
                  return (
                    <div key={i} className="flex min-h-12 items-center gap-1.5 rounded-xl border-2 border-dashed border-[#b08a4a]/70 bg-black/25 px-2 py-1 text-[11px] text-[#fff3d6]" title={tr?.description}>
                      {tr ? (
                        <>
                          <TreasureIcon icon={tr.icon} color={tr.color} className="h-6 w-6 shrink-0" />
                          <span className="line-clamp-2">{tr.name}</span>
                        </>
                      ) : (
                        <span className="opacity-60">Ô trống</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="rounded-2xl bg-black/45 p-3">
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[#f2e3c2]">{t("combatLog")}</p>
              <ul className="max-h-44 space-y-0.5 overflow-y-auto text-xs" aria-live="polite">
                {state.log.slice(0, 12).map((l) => (
                  <li
                    key={l.id}
                    className={cx(
                      l.tone === "crit" ? "font-bold text-amber-300" : l.tone === "damage" ? "text-white" : l.tone === "enemy" ? "text-red-300" : l.tone === "heal" ? "text-emerald-300" : l.tone === "warn" ? "text-orange-300" : l.tone === "status" ? "text-violet-200" : "text-sky-200",
                    )}
                  >
                    <span className="opacity-50">[{l.turn}]</span> {l.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

