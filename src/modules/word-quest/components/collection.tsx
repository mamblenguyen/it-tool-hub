"use client";

// Túi đồ & cửa hàng, Bộ sưu tập (quái vật / ngọc / vật phẩm), Thành tích, Sổ từ vựng (chế độ học từ).
import { useEffect, useState } from "react";
import { MAX_POTIONS, POTIONS, TREASURE_SLOTS } from "../config";
import { ACHIEVEMENTS } from "../data/achievements";
import { ENEMIES } from "../data/enemies";
import { GEMS } from "../data/gems";
import { SHOP_TREASURES, TREASURE_BY_ID, TREASURES } from "../data/treasures";
import type { StringKey } from "../i18n";
import { definitionsFor, DIFFICULTY_LABEL, difficultyOf, topicOf, vietnameseMeaning, type Difficulty, type WordEntry } from "../learning";
import type { SaveData } from "../storage/save-schema";
import type { PotionId } from "../types";
import { EnemyArt, GemIcon, PotionIcon, TreasureIcon } from "./art";
import { cx, GameButton, Parchment, RARITY_STYLE, ScreenHeader } from "./ui";
import { DICTIONARY_CREDIT, WordInfo } from "./WordInfo";

type T = (k: StringKey) => string;

/* ------------------------------- Túi đồ & cửa hàng ------------------------------- */

export function InventoryScreen({
  save, t, onBack, onEquip, onBuyPotion, onBuyTreasure, message,
}: {
  save: SaveData;
  t: T;
  onBack: () => void;
  onEquip: (slot: number, id: string | null) => void;
  onBuyPotion: (id: PotionId) => void;
  onBuyTreasure: (id: string) => void;
  message: string | null;
}) {
  const [selected, setSelected] = useState<string | null>(save.inventory.treasures[0] ?? null);
  const tr = selected ? TREASURE_BY_ID[selected] : null;
  return (
    <div>
      <ScreenHeader title={t("inventory")} subtitle={`${save.player.gold} ${t("gold")} · ${save.inventory.treasures.length}/${TREASURES.length} vật phẩm`} onBack={onBack} backLabel={t("menu")} />
      {message && <p className="mb-3 rounded-xl bg-black/50 p-2 text-center text-sm font-bold text-amber-200">{message}</p>}
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Parchment className="space-y-3">
          <h3 className="font-serif text-lg font-black">Đang trang bị ({TREASURE_SLOTS} ô)</h3>
          <div className="grid grid-cols-3 gap-2">
            {save.inventory.equipped.map((id, slot) => {
              const item = id ? TREASURE_BY_ID[id] : null;
              return (
                <div key={slot} className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#b08a4a] bg-white/40 p-2 text-center text-xs">
                  {item ? (
                    <>
                      <TreasureIcon icon={item.icon} color={item.color} className="h-8 w-8" />
                      <b>{item.name}</b>
                      <button type="button" className="text-[11px] underline" onClick={() => onEquip(slot, null)}>
                        Tháo ra
                      </button>
                    </>
                  ) : (
                    <span className="opacity-60">Ô {slot + 1} trống</span>
                  )}
                </div>
              );
            })}
          </div>
          <h3 className="font-serif text-lg font-black">Vật phẩm sở hữu</h3>
          {save.inventory.treasures.length === 0 && <p className="text-sm opacity-75">Chưa có vật phẩm. Hoàn thành chương và mở rương trên bản đồ để nhận.</p>}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {save.inventory.treasures.map((id) => {
              const item = TREASURE_BY_ID[id];
              const equipped = save.inventory.equipped.includes(id);
              return (
                <button key={id} type="button" onClick={() => setSelected(id)} className={cx("flex items-center gap-2 rounded-xl border-2 bg-white/60 p-2 text-left text-xs", selected === id ? "border-[#4f2f9a]" : "border-transparent")}>
                  <TreasureIcon icon={item.icon} color={item.color} className="h-7 w-7 shrink-0" />
                  <span className="min-w-0">
                    <b className="block truncate">{item.name}</b>
                    <span className={cx("rounded border px-1 text-[10px]", RARITY_STYLE[item.rarity].className)}>{RARITY_STYLE[item.rarity].label}</span>
                    {equipped && <span className="ml-1 text-[10px] font-bold text-emerald-700">● đang dùng</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {tr && (
            <div className="rounded-xl border-2 border-[#4f2f9a]/40 bg-white/60 p-3 text-sm">
              <p className="font-bold">
                {tr.name} <span className={cx("rounded border px-1 text-[10px]", RARITY_STYLE[tr.rarity].className)}>{RARITY_STYLE[tr.rarity].label}</span>
              </p>
              <p>{tr.description}</p>
              <p className="mt-1 text-xs opacity-75">Nhận từ: {tr.unlock}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {Array.from({ length: TREASURE_SLOTS }, (_, slot) => (
                  <GameButton key={slot} tone={save.inventory.equipped[slot] === tr.id ? "gold" : "ghost"} onClick={() => onEquip(slot, tr.id)}>
                    Đặt vào ô {slot + 1}
                  </GameButton>
                ))}
              </div>
            </div>
          )}
        </Parchment>

        <Parchment className="space-y-3">
          <h3 className="font-serif text-lg font-black">{t("potions")}</h3>
          {(Object.keys(POTIONS) as PotionId[]).map((id) => (
            <div key={id} className="flex items-center gap-3 rounded-xl bg-white/50 p-2">
              <PotionIcon potion={id} className="h-9 w-9" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-bold">
                  {POTIONS[id].name} ×{save.inventory.potions[id]} <span className="text-xs font-normal opacity-70">(tối đa {MAX_POTIONS})</span>
                </p>
                <p className="text-xs">{POTIONS[id].description}</p>
              </div>
              <GameButton tone="gold" disabled={save.player.gold < POTIONS[id].price || save.inventory.potions[id] >= MAX_POTIONS} onClick={() => onBuyPotion(id)}>
                Mua {POTIONS[id].price}
              </GameButton>
            </div>
          ))}
          <h3 className="font-serif text-lg font-black">Cửa hàng vật phẩm</h3>
          {SHOP_TREASURES.map((offer) => {
            const item = TREASURE_BY_ID[offer.id];
            const owned = save.inventory.treasures.includes(offer.id);
            const open = save.campaign.claimed.includes(`chapter:ch-${String(offer.requiresChapter).padStart(2, "0")}`);
            return (
              <div key={offer.id} className="flex items-center gap-3 rounded-xl bg-white/50 p-2">
                <TreasureIcon icon={item.icon} color={item.color} className="h-9 w-9" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-bold">{item.name}</p>
                  <p className="text-xs">{item.description}</p>
                  {!open && <p className="text-xs font-bold text-red-700">Mở bán sau chương {offer.requiresChapter}</p>}
                </div>
                <GameButton tone="gold" disabled={owned || !open || save.player.gold < offer.price} onClick={() => onBuyTreasure(offer.id)}>
                  {owned ? "Đã có" : `Mua ${offer.price}`}
                </GameButton>
              </div>
            );
          })}
        </Parchment>
      </div>
    </div>
  );
}

/* ------------------------------- Bộ sưu tập & Thành tích ------------------------------- */

export function CollectionScreen({ save, t, onBack, initialTab = "bestiary" }: { save: SaveData; t: T; onBack: () => void; initialTab?: "bestiary" | "gems" | "treasures" | "achievements" }) {
  const [tab, setTab] = useState(initialTab);
  const tabs = [
    { id: "bestiary", label: "Quái vật" },
    { id: "gems", label: "Ngọc" },
    { id: "treasures", label: "Vật phẩm" },
    { id: "achievements", label: t("achievements") },
  ] as const;
  const unlockedCount = Object.keys(save.achievements).length;
  return (
    <div>
      <ScreenHeader title={tab === "achievements" ? t("achievements") : t("collection")} subtitle={`Thành tích ${unlockedCount}/${ACHIEVEMENTS.length} · Đã gặp ${Object.keys(save.stats.enemiesDefeated).length}/${ENEMIES.length} loại quái`} onBack={onBack} backLabel={t("menu")} />
      <div className="mb-3 flex flex-wrap gap-2">
        {tabs.map((x) => (
          <GameButton key={x.id} tone={tab === x.id ? "gold" : "ghost"} onClick={() => setTab(x.id)}>
            {x.label}
          </GameButton>
        ))}
      </div>
      {tab === "bestiary" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ENEMIES.map((e) => {
            const count = save.stats.enemiesDefeated[e.id] ?? 0;
            const known = count > 0;
            return (
              <Parchment key={e.id} className="flex gap-3">
                <EnemyArt assetId={e.assetId} rank="normal" className={cx("h-20 w-20 shrink-0", !known && "brightness-0 opacity-40")} />
                <div className="min-w-0 text-sm">
                  <p className="font-serif text-base font-black">{known ? e.name : "???"}</p>
                  {known ? (
                    <>
                      <p className="text-xs">{e.description}</p>
                      <p className="mt-1 text-xs opacity-80">{e.behaviorName}</p>
                      <p className="text-xs">
                        Yếu: <b>{e.weaknesses.join(", ")}</b> · Kháng: <b>{e.resistances.join(", ") || "—"}</b>
                      </p>
                      <p className="text-xs font-bold text-emerald-800">Đã hạ: {count}</p>
                    </>
                  ) : (
                    <p className="text-xs opacity-75">Đánh bại đối thủ này để ghi vào bộ sưu tập.</p>
                  )}
                </div>
              </Parchment>
            );
          })}
        </div>
      )}
      {tab === "gems" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.values(GEMS).map((g) => (
            <Parchment key={g.id} className="flex items-center gap-3">
              <GemIcon gem={g.id} className="h-12 w-12 shrink-0" />
              <div className="text-sm">
                <p className="font-serif text-base font-black">{g.name}</p>
                <p>{g.effect}</p>
                <p className="text-xs opacity-80">
                  Xuất hiện sau từ từ {g.minWordLength} chữ · +{g.bonusValue} giá trị ô · hệ {g.element}
                </p>
              </div>
            </Parchment>
          ))}
        </div>
      )}
      {tab === "treasures" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TREASURES.map((tr) => {
            const owned = save.inventory.treasures.includes(tr.id);
            return (
              <Parchment key={tr.id} className={cx("flex gap-3", !owned && "opacity-70")}>
                <TreasureIcon icon={tr.icon} color={owned ? tr.color : "#9a9996"} className="h-10 w-10 shrink-0" />
                <div className="text-sm">
                  <p className="font-bold">
                    {tr.name} <span className={cx("rounded border px-1 text-[10px]", RARITY_STYLE[tr.rarity].className)}>{RARITY_STYLE[tr.rarity].label}</span>
                  </p>
                  <p className="text-xs">{tr.description}</p>
                  <p className="text-xs font-bold">{owned ? "Đã sở hữu" : `Nhận từ: ${tr.unlock}`}</p>
                </div>
              </Parchment>
            );
          })}
        </div>
      )}
      {tab === "achievements" && (
        <div className="grid gap-2 sm:grid-cols-2">
          {ACHIEVEMENTS.map((a) => {
            const at = save.achievements[a.id];
            return (
              <Parchment key={a.id} className={cx("flex items-center gap-3", !at && "opacity-60")}>
                <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg font-black", at ? "bg-amber-400 text-amber-950" : "bg-stone-400 text-white")}>{at ? "★" : "?"}</span>
                <div className="text-sm">
                  <p className="font-bold">{a.name}</p>
                  <p className="text-xs">{a.description}</p>
                  {at && <p className="text-[11px] opacity-70">Đạt ngày {new Date(at).toLocaleDateString("vi-VN")}</p>}
                </div>
              </Parchment>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------- Sổ từ vựng / chế độ học từ ------------------------------- */

const PAGE = 40;

export function LearningScreen({ save, t, onBack, onMark }: { save: SaveData; t: T; onBack: () => void; onMark: (word: string, as: "unknown" | "mastered" | "none") => void }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | "unknown" | "mastered">("all");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<"" | Difficulty>("");
  const [sort, setSort] = useState<"recent" | "count" | "alpha" | "length">("recent");
  const [page, setPage] = useState(0);
  const [defs, setDefs] = useState<Record<string, WordEntry>>({});
  const [loaded, setLoaded] = useState(false);
  const [review, setReview] = useState<{ index: number; reveal: boolean } | null>(null);

  const entries = Object.entries(save.learning.words);
  const allWords = entries.map(([w]) => w);
  // tải nghĩa của mọi từ trong sổ (theo chữ cái đầu, có cache) để lọc theo chủ đề / độ khó
  useEffect(() => {
    let cancelled = false;
    void definitionsFor(allWords).then((d) => {
      if (!cancelled) {
        setDefs(d);
        setLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allWords.length]);

  const rows = entries
    // tìm theo từ tiếng Anh hoặc theo nghĩa tiếng Việt (gõ "biển" ra "sea")
    .filter(([w]) => !q.trim() || w.includes(q.trim().toLowerCase()) || (vietnameseMeaning(defs[w], 6) ?? "").toLowerCase().includes(q.trim().toLowerCase()))
    .filter(([w]) => (status === "unknown" ? save.learning.unknown.includes(w) : status === "mastered" ? save.learning.mastered.includes(w) : true))
    .filter(([w]) => !topic || topicOf(defs[w]) === topic)
    .filter(([w]) => !difficulty || difficultyOf(w, defs[w]) === difficulty)
    .sort(([a, x], [b, y]) => (sort === "count" ? y.count - x.count : sort === "alpha" ? a.localeCompare(b) : sort === "length" ? b.length - a.length : y.last.localeCompare(x.last)));
  const topics = [...new Set(Object.values(defs).map((d) => topicOf(d)).filter((x): x is string => !!x))].sort();
  const totalUses = entries.reduce((s, [, e]) => s + e.count, 0);
  const longest = entries.reduce((l, [w]) => (w.length > l.length ? w : l), "");
  const byLength = [3, 4, 5, 6, 7].map((n) => ({ n, count: entries.filter(([w]) => (n === 7 ? w.length >= 7 : w.length === n)).length }));
  const reviewWords = save.learning.unknown;

  return (
    <div>
      <ScreenHeader title={t("learning")} subtitle="Mọi từ bạn ghép trong game được ghi lại kèm nghĩa tiếng Việt, phiên âm và câu ví dụ (offline)." onBack={onBack} backLabel={t("menu")} />
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[
          { label: "Từ khác nhau", value: entries.length },
          { label: "Lượt dùng", value: totalUses },
          { label: "Chưa biết", value: save.learning.unknown.length },
          { label: "Đã thuộc", value: save.learning.mastered.length },
          { label: "Từ dài nhất", value: longest.toUpperCase() || "—" },
        ].map((s) => (
          <Parchment key={s.label} className="p-2 text-center">
            <p className="text-[11px] opacity-75">{s.label}</p>
            <p className="truncate text-lg font-black">{s.value}</p>
          </Parchment>
        ))}
      </div>
      <Parchment className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-bold">Theo độ dài:</span>
        {byLength.map((b) => (
          <span key={b.n} className="rounded-md bg-white/60 px-2 py-0.5">
            {b.n === 7 ? "7+" : b.n} chữ: <b>{b.count}</b>
          </span>
        ))}
        <GameButton className="ml-auto" tone="gold" disabled={!reviewWords.length} onClick={() => setReview({ index: 0, reveal: false })}>
          Ôn từ chưa biết ({reviewWords.length})
        </GameButton>
      </Parchment>

      {review && reviewWords.length > 0 && (
        <Parchment className="mb-3 text-center">
          <p className="text-xs opacity-70">
            Thẻ {Math.min(review.index + 1, reviewWords.length)}/{reviewWords.length}
          </p>
          <p className="font-serif text-4xl font-black uppercase tracking-widest">{reviewWords[review.index % reviewWords.length]}</p>
          {review.reveal ? (
            <WordInfo word={reviewWords[review.index % reviewWords.length]} entry={defs[reviewWords[review.index % reviewWords.length]]} loaded={loaded} className="mx-auto mt-2 max-w-xl text-left" />
          ) : (
            <GameButton className="mt-2" tone="ghost" onClick={() => setReview({ ...review, reveal: true })}>
              Xem nghĩa
            </GameButton>
          )}
          <div className="mt-3 flex justify-center gap-2">
            <GameButton tone="ghost" onClick={() => setReview({ index: review.index + 1, reveal: false })}>
              Vẫn chưa thuộc → tiếp
            </GameButton>
            <GameButton tone="gold" onClick={() => { onMark(reviewWords[review.index % reviewWords.length], "mastered"); setReview(reviewWords.length > 1 ? { index: review.index, reveal: false } : null); }}>
              Đã thuộc
            </GameButton>
            <GameButton tone="ghost" onClick={() => setReview(null)}>
              Dừng ôn
            </GameButton>
          </div>
        </Parchment>
      )}

      <Parchment className="mb-3 flex flex-wrap gap-2 text-sm">
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Tìm từ…" className="rounded-lg border border-[#b08a4a] bg-white px-2 py-1" />
        <select value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(0); }} className="rounded-lg border border-[#b08a4a] bg-white px-2 py-1">
          <option value="all">Tất cả</option>
          <option value="unknown">Chưa biết</option>
          <option value="mastered">Đã thuộc</option>
        </select>
        <select value={topic} onChange={(e) => { setTopic(e.target.value); setPage(0); }} className="rounded-lg border border-[#b08a4a] bg-white px-2 py-1" disabled={!loaded}>
          <option value="">Mọi chủ đề</option>
          {topics.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select value={difficulty} onChange={(e) => { setDifficulty(e.target.value as Difficulty | ""); setPage(0); }} className="rounded-lg border border-[#b08a4a] bg-white px-2 py-1" disabled={!loaded}>
          <option value="">Mọi độ khó</option>
          {(Object.keys(DIFFICULTY_LABEL) as Difficulty[]).map((d) => (
            <option key={d} value={d}>
              {DIFFICULTY_LABEL[d]}
            </option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="rounded-lg border border-[#b08a4a] bg-white px-2 py-1">
          <option value="recent">Gặp gần đây</option>
          <option value="count">Dùng nhiều nhất</option>
          <option value="length">Dài nhất</option>
          <option value="alpha">A → Z</option>
        </select>
      </Parchment>

      {entries.length === 0 ? (
        <Parchment>
          <p className="text-sm">Sổ còn trống — vào Phiêu lưu và ghép vài từ, chúng sẽ xuất hiện ở đây kèm nghĩa.</p>
        </Parchment>
      ) : (
        <Parchment className="space-y-1.5">
          {rows.slice(page * PAGE, page * PAGE + PAGE).map(([w, e]) => {
            const unknown = save.learning.unknown.includes(w);
            const mastered = save.learning.mastered.includes(w);
            return (
              <div key={w} className="flex flex-wrap items-start gap-2 border-b border-[#b08a4a]/30 pb-1.5 text-sm">
                <b className="w-32 shrink-0 font-serif uppercase tracking-wide">{w}</b>
                <div className="min-w-0 flex-1">
                  <WordInfo word={w} entry={defs[w]} loaded={loaded} compact />
                  <p className="mt-0.5 text-[11px] opacity-70">
                    {DIFFICULTY_LABEL[difficultyOf(w, defs[w])]} · dùng {e.count} lần · sát thương tốt nhất {Math.round(e.best)}
                  </p>
                </div>
                <div className="flex gap-1">
                  <button type="button" onClick={() => onMark(w, unknown ? "none" : "unknown")} className={cx("rounded-md border px-2 py-0.5 text-xs", unknown ? "border-red-600 bg-red-600 text-white" : "border-[#b08a4a]")}>
                    {t("markUnknown")}
                  </button>
                  <button type="button" onClick={() => onMark(w, mastered ? "none" : "mastered")} className={cx("rounded-md border px-2 py-0.5 text-xs", mastered ? "border-emerald-700 bg-emerald-700 text-white" : "border-[#b08a4a]")}>
                    {t("markMastered")}
                  </button>
                </div>
              </div>
            );
          })}
          {rows.length === 0 && <p className="text-sm opacity-75">Không có từ nào khớp bộ lọc.</p>}
          {rows.length > PAGE && (
            <div className="flex items-center justify-center gap-2 pt-2 text-sm">
              <GameButton tone="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>
                ←
              </GameButton>
              <span>
                Trang {page + 1}/{Math.ceil(rows.length / PAGE)}
              </span>
              <GameButton tone="ghost" disabled={(page + 1) * PAGE >= rows.length} onClick={() => setPage(page + 1)}>
                →
              </GameButton>
            </div>
          )}
          <p className="pt-1 text-[10px] opacity-60">{DICTIONARY_CREDIT} Từ không có dữ liệu được ghi là chưa có nghĩa — game không tự đoán nghĩa.</p>
        </Parchment>
      )}
    </div>
  );
}
