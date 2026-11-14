"use client";

// Màn hình kết quả: thắng (EXP, vàng, vật phẩm, lên cấp, chương mới) / thua (thử lại, về bản đồ) + nghĩa các từ vừa dùng.
import { useEffect, useState } from "react";
import { ACHIEVEMENTS } from "../data/achievements";
import { TREASURE_BY_ID } from "../data/treasures";
import type { BattleReport } from "../engine/progression-engine";
import type { StringKey } from "../i18n";
import { definitionsFor, POS_LABEL, topicLabel, type Definition } from "../learning";
import type { SaveData } from "../storage/save-schema";
import type { EnemyRank, PotionId } from "../types";
import { EnemyArt, HeroArt, PotionIcon, TreasureIcon } from "./art";
import { cx, GameButton, Parchment, RARITY_STYLE } from "./ui";
import css from "./word-quest.module.css";

type T = (k: StringKey) => string;

export function WordMeanings({ words, save, t, onMark }: { words: string[]; save: SaveData; t: T; onMark: (word: string, as: "unknown" | "mastered" | "none") => void }) {
  const unique = [...new Set(words)];
  const [defs, setDefs] = useState<Record<string, Definition[]> | null>(null);
  useEffect(() => {
    let cancelled = false;
    void definitionsFor(unique).then((d) => !cancelled && setDefs(d));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unique.join(",")]);
  if (!unique.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="font-serif text-lg font-black">{t("wordsThisBattle")}</h3>
      {!defs && <p className="text-sm opacity-70">Đang tra nghĩa…</p>}
      {defs && (
        <ul className="space-y-1.5">
          {unique.map((w) => {
            const d = defs[w]?.[0];
            const unknown = save.learning.unknown.includes(w);
            const mastered = save.learning.mastered.includes(w);
            return (
              <li key={w} className="rounded-lg border border-[#b08a4a]/50 bg-white/50 p-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="font-serif text-base uppercase tracking-wide">{w}</b>
                  {d && (
                    <span className="text-xs opacity-75">
                      {POS_LABEL[d.pos]} · {topicLabel(d.topic)}
                    </span>
                  )}
                  <span className="ml-auto flex gap-1">
                    <button type="button" onClick={() => onMark(w, unknown ? "none" : "unknown")} className={cx("rounded-md border px-2 py-0.5 text-xs", unknown ? "border-red-600 bg-red-600 text-white" : "border-[#b08a4a]")}>
                      {t("markUnknown")}
                    </button>
                    <button type="button" onClick={() => onMark(w, mastered ? "none" : "mastered")} className={cx("rounded-md border px-2 py-0.5 text-xs", mastered ? "border-emerald-700 bg-emerald-700 text-white" : "border-[#b08a4a]")}>
                      {t("markMastered")}
                    </button>
                  </span>
                </div>
                <p className="mt-0.5 text-xs opacity-85">{d ? d.gloss : t("noMeaning")}</p>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[10px] opacity-60">Nghĩa tiếng Anh từ Princeton WordNet 3.0 (offline).</p>
    </div>
  );
}

export function VictoryScreen({
  report, save, t, enemy, words, nextLabel, onNext, onMap, onMark, reduced,
}: {
  report: BattleReport;
  save: SaveData;
  t: T;
  enemy: { name: string; assetId: string; rank: EnemyRank };
  words: string[];
  nextLabel: string | null;
  onNext: () => void;
  onMap: () => void;
  onMark: (word: string, as: "unknown" | "mastered" | "none") => void;
  reduced: boolean;
}) {
  return (
    <div className={cx("grid gap-4 lg:grid-cols-[1fr_1fr]", reduced && css.reduced)}>
      <Parchment className={cx("space-y-3 text-center", css.fadeIn)}>
        <p className="font-serif text-4xl font-black text-[#4f2f9a]">{t("victory")}</p>
        <div className="mx-auto h-28 w-28 opacity-50 grayscale">
          <EnemyArt assetId={enemy.assetId} rank={enemy.rank} className="h-full w-full" />
        </div>
        <p className="font-bold">
          {enemy.name} {t("enemyDefeated")}!
        </p>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-[#4f2f9a]/15 p-2">
            <p className="text-xs opacity-75">{t("expEarned")}</p>
            <p className="text-2xl font-black">+{report.exp}</p>
          </div>
          <div className="rounded-xl bg-[#d49b1f]/20 p-2">
            <p className="text-xs opacity-75">{t("goldEarned")}</p>
            <p className="text-2xl font-black">+{report.gold}</p>
          </div>
        </div>
        {!report.firstClear && report.exp > 0 && <p className="text-xs opacity-75">Đánh lại / chế độ phụ: phần thưởng giảm, không có vật phẩm.</p>}
        {report.levelUp && (
          <div className={cx("rounded-2xl border-2 border-amber-500 bg-gradient-to-b from-amber-100 to-amber-300 p-3", css.burst)}>
            <div className="mx-auto h-20 w-20">
              <HeroArt className="h-full w-full" />
            </div>
            <p className="font-serif text-2xl font-black text-amber-900">{t("levelUp")}</p>
            <p className="font-bold">
              {t("level")} {report.levelUp.from} → {report.levelUp.to}
            </p>
            <p className="text-xs">Máu, sức đánh và phòng thủ tăng · nhận thêm bình thuốc</p>
          </div>
        )}
        {(report.treasures.length > 0 || Object.values(report.potions).some((n) => (n ?? 0) > 0)) && (
          <div className="space-y-2 text-left">
            <p className="font-bold">{t("rewards")}</p>
            {report.treasures.map((id) => {
              const tr = TREASURE_BY_ID[id];
              return (
                <div key={id} className={cx("flex items-center gap-2 rounded-xl border-2 border-amber-500 bg-white/70 p-2", css.burst)}>
                  <TreasureIcon icon={tr.icon} color={tr.color} className="h-8 w-8" />
                  <div className="min-w-0">
                    <p className="font-bold">
                      {tr.name} <span className={cx("rounded border px-1 text-[10px]", RARITY_STYLE[tr.rarity].className)}>{RARITY_STYLE[tr.rarity].label}</span>
                    </p>
                    <p className="text-xs">{tr.description}</p>
                  </div>
                </div>
              );
            })}
            <div className="flex flex-wrap gap-2">
              {(Object.entries(report.potions) as [PotionId, number][]).filter(([, n]) => n > 0).map(([id, n]) => (
                <span key={id} className="flex items-center gap-1 rounded-lg bg-white/70 px-2 py-1 text-sm font-bold">
                  <PotionIcon potion={id} className="h-5 w-5" /> {id} ×{n}
                </span>
              ))}
            </div>
          </div>
        )}
        {report.chapterCompleted && <p className="rounded-xl bg-emerald-700 p-2 font-bold text-white">Hoàn thành chương! Chương tiếp theo đã mở.</p>}
        {report.achievements.map((id) => (
          <p key={id} className="rounded-xl bg-[#4f2f9a] p-2 text-sm font-bold text-white">
            Thành tích mới: {ACHIEVEMENTS.find((a) => a.id === id)?.name}
          </p>
        ))}
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          {nextLabel && (
            <GameButton tone="gold" onClick={onNext}>
              {nextLabel}
            </GameButton>
          )}
          <GameButton tone="ghost" onClick={onMap}>
            {t("backToMap")}
          </GameButton>
        </div>
      </Parchment>
      <Parchment>
        <WordMeanings words={words} save={save} t={t} onMark={onMark} />
        {!words.length && <p className="text-sm opacity-75">Trận này bạn chưa ghép từ nào.</p>}
      </Parchment>
    </div>
  );
}

export function DefeatScreen({ t, save, enemyName, words, progressLabel, onRetry, onMap, onMark }: { t: T; save: SaveData; enemyName: string; words: string[]; progressLabel: string; onRetry: () => void; onMap: () => void; onMark: (word: string, as: "unknown" | "mastered" | "none") => void }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Parchment className={cx("space-y-3 text-center", css.fadeIn)}>
        <p className="font-serif text-4xl font-black text-red-800">{t("defeat")}</p>
        <div className="mx-auto h-28 w-28 rotate-90 opacity-60 grayscale">
          <HeroArt className="h-full w-full" />
        </div>
        <p className="font-bold">
          {t("playerDefeated")} trước {enemyName}.
        </p>
        <p className="text-sm">
          {t("progress")}: {progressLabel}. Tiến trình, vật phẩm và cấp độ của bạn được giữ nguyên.
        </p>
        <p className="text-xs opacity-80">Mẹo: từ dài gây sát thương lớn hơn nhiều; dùng bình máu khi HP thấp; trang bị vật phẩm ở Túi đồ; đánh lại các trận đã qua để lên cấp.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <GameButton tone="gold" onClick={onRetry}>
            {t("retry")}
          </GameButton>
          <GameButton tone="ghost" onClick={onMap}>
            {t("backToMap")}
          </GameButton>
        </div>
      </Parchment>
      <Parchment>
        <WordMeanings words={words} save={save} t={t} onMark={onMark} />
        {!words.length && <p className="text-sm opacity-75">Trận này bạn chưa ghép từ nào.</p>}
      </Parchment>
    </div>
  );
}
