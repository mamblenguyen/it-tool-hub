"use client";

// Main Menu, bản đồ chiến dịch, Mini Games, Cài đặt.
import { useRef, useState } from "react";
import { expToNext } from "../config";
import { BOOKS, CHAPTERS_DATA } from "../data/campaign";
import { TREASURE_BY_ID } from "../data/treasures";
import { campaignProgress, isChapterCompleted, isChapterUnlocked, isNodeCleared, isNodeUnlocked } from "../engine/campaign-engine";
import { MODES, todayKey, type ModeInfo } from "../engine/modes";
import type { StringKey } from "../i18n";
import type { SaveData } from "../storage/save-schema";
import type { BattleNode, Chapter } from "../types";
import { HeroArt, NodeIcon, ThemeBackdrop } from "./art";
import { Bar, cx, GameButton, Parchment, ScreenHeader } from "./ui";
import css from "./word-quest.module.css";

type T = (k: StringKey) => string;

/* ------------------------------- Main Menu ------------------------------- */

export function MainMenu({ save, t, onAction }: { save: SaveData; t: T; onAction: (a: "new" | "continue" | "map" | "arena" | "modes" | "achievements" | "collection" | "inventory" | "learning" | "settings") => void }) {
  const progress = campaignProgress(save);
  const arena = MODES.find((m) => m.id === "arena")!;
  const hasProgress = save.stats.battles > 0 || progress.nodes > 0;
  const items: { key: Parameters<typeof onAction>[0]; label: string; disabled?: boolean; hint?: string; tone?: "primary" | "gold" | "ghost" }[] = [
    { key: "continue", label: t("continue"), disabled: !hasProgress, hint: hasProgress ? undefined : "Chưa có hành trình nào", tone: "gold" },
    { key: "new", label: t("newGame"), tone: hasProgress ? "ghost" : "gold" },
    { key: "map", label: t("adventure"), tone: "primary" },
    { key: "arena", label: t("arena"), disabled: !arena.unlocked(save), hint: arena.unlocked(save) ? undefined : arena.requirement, tone: "primary" },
    { key: "modes", label: t("miniGames"), tone: "primary" },
    { key: "inventory", label: t("inventory"), tone: "ghost" },
    { key: "learning", label: t("learning"), tone: "ghost" },
    { key: "achievements", label: t("achievements"), tone: "ghost" },
    { key: "collection", label: t("collection"), tone: "ghost" },
    { key: "settings", label: t("settings"), tone: "ghost" },
  ];
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <Parchment className="flex flex-col items-center text-center">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#8a6410]">Deluxe Edition</p>
        <h1 className="font-serif text-4xl font-black text-[#4f2f9a] sm:text-5xl">{t("title")}</h1>
        <p className="mt-1 max-w-md text-sm">{t("tagline")}</p>
        <div className={cx("my-3 h-40 w-40", css.idle)}>
          <HeroArt className="h-full w-full" title={save.player.name} />
        </div>
        <p className="font-bold">
          {save.player.name} · {t("level")} {save.player.level} · {save.player.gold} {t("gold")}
        </p>
        <Bar value={save.player.exp} max={expToNext(save.player.level)} color="linear-gradient(90deg,#7a4fd1,#b49cf0)" label={`EXP ${save.player.exp}/${expToNext(save.player.level)}`} className="mt-2 w-full max-w-xs" />
        <div className="mt-4 w-full max-w-xs space-y-1 text-left text-xs">
          <p className="font-bold">
            {t("progress")}: {progress.chapters}/{progress.totalChapters} chương · {progress.percent}%
          </p>
          {progress.books.map((b, i) => (
            <Bar key={b.id} value={b.completed} max={b.total} color="linear-gradient(90deg,#d49b1f,#f7d774)" label={`Book ${["I", "II", "III"][i]}: ${b.completed}/${b.total}`} className="h-3.5" />
          ))}
        </div>
      </Parchment>
      <div className="grid content-start gap-2.5 sm:grid-cols-2">
        {items.map((item) => (
          <GameButton key={item.key} tone={item.tone} disabled={item.disabled} onClick={() => onAction(item.key)} className="min-h-14 flex-col text-base">
            {item.label}
            {item.hint && <span className="text-[11px] font-normal opacity-80">{item.hint}</span>}
          </GameButton>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------- Campaign Map ------------------------------- */

const NODE_LABEL: Record<BattleNode["kind"], string> = { battle: "Trận thường", elite: "Tinh anh", treasure: "Rương báu", boss: "Boss" };

export function CampaignMap({ save, t, onBack, onPlay }: { save: SaveData; t: T; onBack: () => void; onPlay: (node: BattleNode) => void }) {
  const current = CHAPTERS_DATA.find((c) => c.id === save.campaign.currentChapterId) ?? CHAPTERS_DATA[0];
  const [bookId, setBookId] = useState(current.bookId);
  const [chapterId, setChapterId] = useState(current.id);
  const chapter = CHAPTERS_DATA.find((c) => c.id === chapterId) ?? current;
  const progress = campaignProgress(save);
  const chapters = CHAPTERS_DATA.filter((c) => c.bookId === bookId);

  const status = (c: Chapter) => (isChapterCompleted(save, c) ? "done" : isChapterUnlocked(save, c) ? "open" : "locked");

  return (
    <div>
      <ScreenHeader title={t("adventure")} subtitle={`${progress.chapters}/30 chương · ${progress.nodes}/${progress.totalNodes} trận · ${progress.percent}%`} onBack={onBack} backLabel={t("menu")} />
      <div className="mb-3 flex flex-wrap gap-2">
        {BOOKS.map((b, i) => {
          const p = progress.books[i];
          return (
            <button key={b.id} type="button" onClick={() => setBookId(b.id)} className={cx("rounded-xl border-2 px-3 py-2 text-left text-sm font-bold", bookId === b.id ? "border-[#f7d774] bg-[#4f2f9a] text-white" : "border-[#b08a4a] bg-[#fff8e6]/85 text-[#3b2a14]")}>
              Book {["I", "II", "III"][i]} — {b.title}
              <span className="block text-[11px] font-normal opacity-80">
                {b.subtitle} · {p.completed}/{p.total}
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <Parchment className="max-h-[32rem] space-y-1.5 overflow-y-auto p-2">
          {chapters.map((c) => {
            const st = status(c);
            return (
              <button
                key={c.id}
                type="button"
                disabled={st === "locked"}
                onClick={() => setChapterId(c.id)}
                className={cx("flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm", c.id === chapter.id ? "border-[#4f2f9a] bg-[#4f2f9a]/15" : "border-transparent hover:bg-black/5", st === "locked" && "cursor-not-allowed opacity-50")}
              >
                <span className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-black", st === "done" ? "bg-emerald-600 text-white" : st === "open" ? "bg-[#d49b1f] text-[#3b2a14]" : "bg-stone-400 text-white")}>{st === "done" ? "✓" : c.index}</span>
                <span className="min-w-0">
                  <span className="block truncate font-bold">{c.name}</span>
                  <span className="block text-[11px] opacity-75">
                    {c.theme} · Lv {c.recommendedLevel}
                    {st === "locked" ? ` · ${t("locked")}` : ""}
                  </span>
                </span>
              </button>
            );
          })}
        </Parchment>

        <div className="relative overflow-hidden rounded-2xl border-4 border-[#5a3d1c]">
          <ThemeBackdrop theme={chapter.theme} className="absolute inset-0 h-full w-full" />
          <div className="relative space-y-3 p-4 text-[#fff3d6]">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-200">
                Chapter {chapter.index} · {chapter.theme}
              </p>
              <h3 className="font-serif text-2xl font-black">{chapter.name}</h3>
              <p className="text-sm opacity-90">{chapter.description}</p>
              <p className="mt-1 text-xs opacity-80">
                Cấp đề nghị: {chapter.recommendedLevel} (bạn: {save.player.level})
                {chapter.rewardIds.length > 0 && ` · Vật phẩm: ${chapter.rewardIds.map((id) => TREASURE_BY_ID[id]?.name).join(", ")}`}
              </p>
            </div>
            <ol className="flex flex-wrap items-stretch gap-2">
              {chapter.nodes.map((node, i) => {
                const cleared = isNodeCleared(save, node.id);
                const open = isNodeUnlocked(save, node);
                const canReplay = cleared && node.kind !== "treasure";
                return (
                  <li key={node.id} className="flex items-center gap-2">
                    {i > 0 && <span className="text-amber-200/70">→</span>}
                    <button
                      type="button"
                      disabled={!open || (cleared && !canReplay)}
                      onClick={() => onPlay(node)}
                      className={cx(
                        "flex w-36 flex-col items-center gap-1 rounded-xl border-2 p-2 text-center text-xs font-bold transition",
                        node.kind === "boss" ? "border-amber-300" : node.kind === "elite" ? "border-fuchsia-300" : "border-[#b08a4a]",
                        cleared ? "bg-emerald-900/70" : open ? cx("bg-black/55 hover:bg-black/70", css.glow) : "bg-black/40 opacity-50",
                      )}
                    >
                      <NodeIcon kind={node.kind} className="h-7 w-7" />
                      <span className="line-clamp-2">{node.name}</span>
                      <span className="font-normal opacity-80">
                        {NODE_LABEL[node.kind]}
                        {node.enemy ? ` · Lv ${node.enemy.level}` : ""}
                      </span>
                      <span className="font-normal text-amber-200">{cleared ? (canReplay ? "Đã qua · đánh lại" : t("completed")) : open ? (node.kind === "treasure" ? t("openChest") : t("start")) : t("locked")}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {chapter.nodes.some((n) => n.specialRules.length) && (
              <p className="text-xs opacity-85">Luật đặc biệt của chương: {[...new Set(chapter.nodes.flatMap((n) => n.specialRules))].map(ruleLabel).join(" · ")}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export const RULE_LABEL: Record<string, string> = {
  extraVowels: "Nhiều nguyên âm",
  scarceVowels: "Ít nguyên âm",
  lockedStart: "Bắt đầu với 2 ô bị khoá",
  plagueStart: "Bắt đầu với 2 ô nhiễm độc",
  gemStart: "Có sẵn một viên ngọc",
  enemyRegen: "Quái tự hồi máu",
  enemyFury: "Quái hung hãn (+20% công)",
  longWordBonus: "Từ dài +20%",
  noScramble: "Không được xáo bảng",
  rareLetters: "Nhiều chữ hiếm",
};
const ruleLabel = (r: string) => RULE_LABEL[r] ?? r;

/* ------------------------------- Mini Games ------------------------------- */

export function ModesScreen({ save, t, onBack, onStart }: { save: SaveData; t: T; onBack: () => void; onStart: (mode: ModeInfo["id"]) => void }) {
  const record: Record<ModeInfo["id"], string> = {
    arena: `Thắng: ${save.modes.arenaWins}`,
    daily: save.modes.daily.date === todayKey() ? `Điểm hôm nay: ${save.modes.daily.score}` : "Chưa chơi hôm nay",
    wordMaster: `Kỷ lục: ${save.modes.wordMasterBest}`,
    bossRush: `Kỷ lục: ${save.modes.bossRushBest} boss`,
    endless: `Kỷ lục: đợt ${save.modes.endlessBest}`,
  };
  return (
    <div>
      <ScreenHeader title={t("miniGames")} subtitle="Các chế độ dùng chung bảng chữ và hệ thống chiến đấu của chiến dịch." onBack={onBack} backLabel={t("menu")} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MODES.map((m) => {
          const open = m.unlocked(save);
          return (
            <Parchment key={m.id} className="flex flex-col">
              <h3 className="font-serif text-xl font-black text-[#4f2f9a]">{m.name}</h3>
              <p className="mt-1 flex-1 text-sm">{m.description}</p>
              <p className="mt-2 text-xs font-bold text-[#8a6410]">{open ? record[m.id] : `Mở khi: ${m.requirement}`}</p>
              <GameButton className="mt-3" tone={open ? "primary" : "ghost"} disabled={!open} onClick={() => onStart(m.id)}>
                {open ? t("start") : t("locked")}
              </GameButton>
            </Parchment>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------- Settings ------------------------------- */

export function SettingsScreen({
  save, t, persistent, hasBackup, onBack, onChange, onReset, onExport, onImport, onRestore,
}: {
  save: SaveData;
  t: T;
  persistent: boolean;
  hasBackup: boolean;
  onBack: () => void;
  onChange: (settings: SaveData["settings"]) => void;
  onReset: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onRestore: () => void;
}) {
  const s = save.settings;
  const file = useRef<HTMLInputElement>(null);
  const row = "flex flex-wrap items-center justify-between gap-3 border-b border-[#b08a4a]/40 py-3";
  return (
    <div>
      <ScreenHeader title={t("settings")} onBack={onBack} backLabel={t("menu")} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Parchment>
          <label className={row}>
            <span className="font-bold">{t("sound")}</span>
            <input type="checkbox" className="h-5 w-5" checked={s.sound} onChange={(e) => onChange({ ...s, sound: e.target.checked })} />
          </label>
          <label className={row}>
            <span className="font-bold">{t("music")}</span>
            <input type="checkbox" className="h-5 w-5" checked={s.music} onChange={(e) => onChange({ ...s, music: e.target.checked })} />
          </label>
          <label className={row}>
            <span className="font-bold">
              {t("volume")} ({Math.round(s.volume * 100)}%)
            </span>
            <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => onChange({ ...s, volume: Number(e.target.value) })} />
          </label>
          <label className={row}>
            <span className="font-bold">{t("animation")}</span>
            <select className="rounded-lg border border-[#b08a4a] bg-white px-2 py-1" value={s.animation} onChange={(e) => onChange({ ...s, animation: e.target.value as "full" | "reduced" })}>
              <option value="full">{t("animationFull")}</option>
              <option value="reduced">{t("animationReduced")}</option>
            </select>
          </label>
          <label className={cx(row, "border-0")}>
            <span className="font-bold">{t("language")}</span>
            <select className="rounded-lg border border-[#b08a4a] bg-white px-2 py-1" value={s.language} onChange={(e) => onChange({ ...s, language: e.target.value as "vi" | "en" })}>
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </label>
        </Parchment>
        <Parchment className="space-y-3">
          <h3 className="font-serif text-lg font-black">{t("saveManagement")}</h3>
          <p className="text-sm">
            Bản lưu nằm trong IndexedDB của trình duyệt này, tách riêng theo tài khoản Hub, tự lưu sau mỗi trận / phần thưởng / thay đổi trang bị. Mỗi lần lưu, bản trước được giữ làm bản sao lưu.
            {!persistent && <b className="block text-red-700">Trình duyệt đang chặn IndexedDB (ví dụ chế độ ẩn danh): tiến trình chỉ giữ tới khi đóng tab — hãy xuất bản lưu.</b>}
          </p>
          <p className="text-xs opacity-80">Lưu lần cuối: {new Date(save.savedAt).toLocaleString("vi-VN")}</p>
          <div className="flex flex-wrap gap-2">
            <GameButton tone="ghost" onClick={onExport}>
              {t("exportSave")}
            </GameButton>
            <GameButton tone="ghost" onClick={() => file.current?.click()}>
              {t("importSave")}
            </GameButton>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ""; }} />
            <GameButton tone="ghost" disabled={!hasBackup} onClick={onRestore}>
              {t("restoreBackup")}
            </GameButton>
            <GameButton tone="danger" onClick={onReset}>
              {t("resetGame")}
            </GameButton>
          </div>
        </Parchment>
      </div>
    </div>
  );
}
