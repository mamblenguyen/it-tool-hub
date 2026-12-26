"use client";

// GameShell của 365 Word Quest: mở bản lưu (IndexedDB, theo tài khoản), tải từ điển khi cần, điều hướng màn hình,
// dựng trận cho từng chế độ, áp kết quả trận vào bản lưu và tự lưu (sau trận, phần thưởng, đổi trang bị, cài đặt).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { audio } from "../audio/audio-manager";
import { BOSS_TITLE, CHAPTER_BY_ID, NODE_BY_ID } from "../data/campaign";
import { ENEMY_BY_ID } from "../data/enemies";
import type { BattleSetup, BattleState } from "../engine/battle-engine";
import { campaignProgress, currentChapter, nextNode } from "../engine/campaign-engine";
import { loadDictionary, type WordChecker } from "../engine/dictionary";
import { arenaEncounter, bossRushQueue, dailyEncounter, dailyScore, endlessEncounter, todayKey, type Encounter, type ModeInfo } from "../engine/modes";
import { applyBattleResult, buyPotion, buyTreasure, equip, heroStats, markWord, openTreasure, recordWords, type BattleReport } from "../engine/progression-engine";
import { translator } from "../i18n";
import { createBrowserStorage } from "../storage/indexeddb";
import { decideSync, saveSummary } from "../storage/cloud-sync";
import { SaveManager } from "../storage/save-manager";
import { parseSave, type SaveData } from "../storage/save-schema";
import { loadCloudSave, pushCloudSave } from "../cloud-actions";
import type { BattleNode, EnemyRank, PotionId } from "../types";
import { PotionIcon, TreasureIcon } from "./art";
import { BattleScreen } from "./BattleScreen";
import { CollectionScreen, InventoryScreen, LearningScreen } from "./collection";
import { CampaignMap, MainMenu, ModesScreen, SettingsScreen } from "./menus";
import { DefeatScreen, VictoryScreen } from "./results";
import { cx, GameButton, Parchment } from "./ui";
import { WordMaster } from "./WordMaster";
import { TREASURE_BY_ID } from "../data/treasures";
import css from "./word-quest.module.css";

type BattleCtx =
  | { kind: "campaign"; nodeId: string }
  | { kind: "arena"; seed: string }
  | { kind: "daily"; date: string }
  | { kind: "bossRush"; index: number; hp?: number }
  | { kind: "endless"; wave: number; hp?: number; runSeed: string };

type Screen =
  | { name: "menu" }
  | { name: "map" }
  | { name: "modes" }
  | { name: "inventory" }
  | { name: "collection"; tab?: "bestiary" | "gems" | "treasures" | "achievements" }
  | { name: "learning" }
  | { name: "settings" }
  | { name: "wordMaster"; seed: string }
  | { name: "battle"; ctx: BattleCtx; setup: BattleSetup; title: string; theme: string; key: number }
  | { name: "result"; ctx: BattleCtx; won: boolean; report: BattleReport; enemy: { name: string; assetId: string; rank: EnemyRank }; words: string[]; heroHp: number }
  | { name: "chest"; report: BattleReport };

const MODE_THEME: Record<Exclude<BattleCtx["kind"], "campaign">, string> = { arena: "Ancient Library", daily: "Crystal Valley", bossRush: "Shadow Realm", endless: "Dark Labyrinth" };
const MODE_LABEL: Record<BattleCtx["kind"], string> = { campaign: "Phiêu lưu", arena: "Arena", daily: "Daily Word Challenge", bossRush: "Boss Rush", endless: "Endless Battle" };
const rankName = (archetypeId: string, rank: EnemyRank) => `${rank === "boss" ? "Boss " : rank === "elite" ? "Elite " : ""}${ENEMY_BY_ID[archetypeId]?.name ?? archetypeId}`;

export function WordQuestApp({ userId, playerName }: { userId: string; playerName: string }) {
  const manager = useRef<SaveManager | null>(null);
  const [save, setSave] = useState<SaveData | null>(null);
  const [persistent, setPersistent] = useState(true);
  const [hasBackup, setHasBackup] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: "menu" });
  const [dict, setDict] = useState<WordChecker | null>(null);
  const [dictError, setDictError] = useState<string | null>(null);
  const [shopMessage, setShopMessage] = useState<string | null>(null);
  const battleCounter = useRef(0);

  /* ---------- đồng bộ với tài khoản (storage/cloud-sync.ts) ---------- */
  const [cloud, setCloud] = useState<"syncing" | "synced" | "offline">("syncing");
  const [conflict, setConflict] = useState<{ local: SaveData; cloud: SaveData } | null>(null);
  const saveRef = useRef<SaveData | null>(null);
  const screenRef = useRef<Screen["name"]>("menu");
  /** savedAt của bản trên tài khoản mà máy này biết chắc (lần đồng bộ thành công gần nhất) */
  const syncedRef = useRef<string | null>(null);
  /** bản đã lưu trên máy nhưng chưa đẩy lên tài khoản */
  const pendingRef = useRef<SaveData | null>(null);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushing = useRef(false);
  const conflictOpen = useRef(false);
  /** flush gọi lại chính nó (thử lại) qua ref, để useCallback không phụ thuộc vào chính nó */
  const flushRef = useRef<() => Promise<void>>(async () => undefined);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);
  useEffect(() => {
    screenRef.current = screen.name;
  }, [screen.name]);

  const markSynced = useCallback((savedAt: string) => {
    syncedRef.current = savedAt;
    void manager.current?.setSynced(savedAt);
    setCloud("synced");
  }, []);

  const openConflict = useCallback((local: SaveData, other: SaveData) => {
    conflictOpen.current = true;
    setConflict({ local, cloud: other });
  }, []);

  /** Đẩy bản chờ lên tài khoản. Mất mạng: giữ lại, thử lại ở lần lưu sau hoặc khi rời tab. */
  const flush = useCallback(async () => {
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = null;
    const next = pendingRef.current;
    if (!next || pushing.current || conflictOpen.current) return;
    pushing.current = true;
    setCloud("syncing");
    try {
      const res = await pushCloudSave(JSON.stringify(next), syncedRef.current);
      if (!res.ok) {
        setCloud("offline");
        return;
      }
      if (res.data.status === "saved") {
        if (pendingRef.current === next) pendingRef.current = null;
        markSynced(next.savedAt);
        return;
      }
      const raw: unknown = JSON.parse(res.data.cloud);
      if (raw === null) {
        // bản trên tài khoản vừa bị xoá: lần đẩy sau tạo lại
        syncedRef.current = null;
        setCloud("offline");
        return;
      }
      const other = parseSave(raw);
      if (other.ok) openConflict(saveRef.current ?? next, other.save);
      else {
        setCloud("offline");
        setNotice(`Không đồng bộ được: bản lưu trên tài khoản không đọc được (${other.error}). Tiến trình vẫn lưu trên máy này.`);
      }
    } catch {
      setCloud("offline");
    } finally {
      pushing.current = false;
      if (pendingRef.current && pendingRef.current !== next && !conflictOpen.current) pushTimer.current = setTimeout(() => void flushRef.current(), 1500);
    }
  }, [markSynced, openConflict]);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const queuePush = useCallback(
    (saved: SaveData) => {
      pendingRef.current = saved;
      if (pushTimer.current) clearTimeout(pushTimer.current);
      pushTimer.current = setTimeout(() => void flush(), 1500);
    },
    [flush],
  );

  /** So bản trên máy với bản trên tài khoản và quyết định dùng bản nào. */
  const applyCloud = useCallback(
    async (m: SaveManager, local: SaveData, localIsNew: boolean, res: Awaited<ReturnType<typeof loadCloudSave>> | null) => {
      if (!res?.ok) {
        setSave(local);
        setCloud("offline");
        if (!localIsNew && local.savedAt !== syncedRef.current) pendingRef.current = local;
        return;
      }
      let other: SaveData | null = null;
      if (res.data !== null) {
        const parsed = parseSave(JSON.parse(res.data));
        if (!parsed.ok) {
          setSave(local);
          setCloud("offline");
          setNotice(`Bản lưu trên tài khoản không đọc được (${parsed.error}). Đang dùng bản trên máy này.`);
          return;
        }
        other = parsed.save;
      }
      const decision = decideSync({ local, localIsNew, cloud: other, synced: syncedRef.current });
      if (decision.action === "use-cloud" && other) {
        const adopted = await m.adopt(other);
        setSave(adopted);
        setHasBackup(await m.hasBackup());
        pendingRef.current = null;
        markSynced(adopted.savedAt);
        setNotice(localIsNew ? "Đã tải tiến trình từ tài khoản của bạn." : "Đã cập nhật tiến trình mới nhất từ thiết bị khác.");
      } else if (decision.action === "ask" && other) {
        setSave(local);
        openConflict(local, other);
      } else {
        setSave(local);
        if (decision.action === "keep-local" && decision.push) {
          pendingRef.current = local;
          void flush();
        } else if (other) markSynced(local.savedAt);
        else setCloud("synced");
      }
    },
    [flush, markSynced, openConflict],
  );

  /* ---------- mở bản lưu ---------- */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { storage, persistent: ok } = await createBrowserStorage();
      const m = new SaveManager(storage, `slot:${userId}`);
      const loaded = await m.load(playerName);
      syncedRef.current = await m.getSynced();
      // chờ bản trên tài khoản tối đa vài giây để không chơi nhầm trên bản cũ; mạng chậm thì chơi bản trên máy
      const res = await Promise.race([loadCloudSave().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 6000))]);
      if (cancelled) return;
      manager.current = m;
      setPersistent(ok);
      setHasBackup(await m.hasBackup());
      if (loaded.warning) setNotice(loaded.warning);
      else if (loaded.migratedFrom) setNotice(`Bản lưu đã được nâng cấp từ phiên bản ${loaded.migratedFrom}.`);
      await applyCloud(m, loaded.save, loaded.source === "new", res);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, playerName, applyCloud]);

  /* rời tab: đẩy ngay bản chờ; quay lại tab (đang ở menu): lấy tiến trình mới từ thiết bị khác nếu có */
  useEffect(() => {
    const onVisibility = () => {
      const m = manager.current;
      if (!m) return;
      if (document.visibilityState === "hidden") {
        void flush();
        return;
      }
      const idle = ["menu", "map", "modes", "inventory", "collection", "learning", "settings"].includes(screenRef.current);
      const current = saveRef.current;
      if (!idle || !current || pendingRef.current || conflictOpen.current) return;
      void loadCloudSave()
        .catch(() => null)
        .then((res) => applyCloud(m, current, false, res));
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [flush, applyCloud]);

  /** Lưu (tự sao lưu bản trước) rồi đồng bộ lên tài khoản. Lưu lỗi: báo cho người chơi, dữ liệu cũ vẫn an toàn. */
  const persist = useCallback(
    (next: SaveData) => {
      setSave(next);
      void manager.current
        ?.save(next)
        .then((saved) => {
          setHasBackup(true);
          queuePush(saved);
        })
        .catch((e: unknown) => setNotice(`Không lưu được tiến trình: ${e instanceof Error ? e.message : String(e)}`));
    },
    [queuePush],
  );

  /** Người chơi chọn giữ bản nào khi máy này và tài khoản cùng có tiến trình khác nhau. */
  const resolveConflict = useCallback(
    async (keep: "local" | "cloud") => {
      const m = manager.current;
      if (!m || !conflict) return;
      conflictOpen.current = false;
      setConflict(null);
      if (keep === "cloud") {
        const adopted = await m.adopt(conflict.cloud);
        setSave(adopted);
        setHasBackup(await m.hasBackup());
        pendingRef.current = null;
        markSynced(adopted.savedAt);
        setNotice("Đã dùng tiến trình trên tài khoản. Bản trên máy này được giữ làm bản sao lưu (khôi phục trong Cài đặt).");
      } else {
        // ghi đè bản trên tài khoản bằng bản trên máy (so với đúng bản vừa xem để không đè nhầm bản mới hơn nữa)
        syncedRef.current = conflict.cloud.savedAt;
        pendingRef.current = saveRef.current ?? conflict.local;
        await flush();
      }
    },
    [conflict, flush, markSynced],
  );

  /* ---------- âm thanh ---------- */
  useEffect(() => {
    if (save) audio.configure(save.settings);
  }, [save]);
  useEffect(() => {
    const unlock = () => {
      audio.unlock();
      audio.startMusic();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      audio.stopMusic();
    };
  }, []);

  /* ---------- từ điển (tải khi cần) ---------- */
  const ensureDict = useCallback(async () => {
    if (dict) return dict;
    try {
      const d = await loadDictionary();
      setDict(d);
      setDictError(null);
      return d;
    } catch (e) {
      setDictError(e instanceof Error ? e.message : "Không tải được từ điển");
      return null;
    }
  }, [dict]);

  const t = useMemo(() => translator(save?.settings.language ?? "vi"), [save?.settings.language]);
  const reduced = save?.settings.animation === "reduced";

  /* ---------- dựng trận ---------- */
  const startBattle = useCallback(
    async (ctx: BattleCtx) => {
      if (!save) return;
      const d = await ensureDict();
      if (!d) return;
      let enc: Encounter | null = null;
      let rules: BattleSetup["rules"] = [];
      let board: BattleSetup["board"];
      let enemy: BattleSetup["enemy"];
      let seed: string;
      let title: string;
      let theme: string;
      let hp: number | undefined;
      if (ctx.kind === "campaign") {
        const node = NODE_BY_ID[ctx.nodeId];
        if (!node?.enemy) return;
        enemy = node.enemy;
        rules = node.specialRules;
        board = node.board;
        seed = `${node.id}-${Date.now()}`;
        title = node.kind === "boss" ? BOSS_TITLE[node.chapterId] : rankName(enemy.archetypeId, enemy.rank);
        theme = CHAPTER_BY_ID[node.chapterId].theme;
      } else {
        if (ctx.kind === "arena") enc = arenaEncounter(save, ctx.seed);
        else if (ctx.kind === "daily") enc = dailyEncounter(ctx.date, save.player.level);
        else if (ctx.kind === "bossRush") enc = bossRushQueue(save)[ctx.index] ?? null;
        else enc = endlessEncounter(save, ctx.wave, ctx.runSeed);
        if (!enc) return;
        enemy = { archetypeId: enc.archetypeId, rank: enc.rank, level: enc.level };
        rules = enc.rules;
        seed = ctx.kind === "daily" ? enc.seed : `${enc.seed}-${Date.now()}`;
        title = rankName(enc.archetypeId, enc.rank);
        theme = MODE_THEME[ctx.kind];
        if (ctx.kind === "bossRush" || ctx.kind === "endless") hp = ctx.hp;
      }
      const stats = heroStats(save.player.level);
      const setup: BattleSetup = {
        seed,
        hero: { name: save.player.name, level: save.player.level, ...stats, hp },
        equipped: save.inventory.equipped,
        potions: save.inventory.potions,
        enemy,
        rules,
        board,
        modeId: ctx.kind,
        nodeId: ctx.kind === "campaign" ? ctx.nodeId : undefined,
      };
      battleCounter.current += 1;
      setScreen({ name: "battle", ctx, setup, title, theme, key: battleCounter.current });
    },
    [save, ensureDict],
  );

  const playNode = useCallback(
    (node: BattleNode) => {
      if (!save) return;
      if (node.kind === "treasure") {
        const r = openTreasure(save, node.id);
        if (r.report) {
          audio.play("gem");
          persist(r.save);
          setScreen({ name: "chest", report: r.report });
        }
        return;
      }
      void startBattle({ kind: "campaign", nodeId: node.id });
    },
    [save, persist, startBattle],
  );

  /* ---------- kết thúc trận ---------- */
  const finishBattle = useCallback(
    (ctx: BattleCtx, state: BattleState) => {
      if (!save) return;
      const won = state.phase === "VICTORY";
      const enc = state.setup.enemy;
      const factor = ctx.kind === "arena" ? 0.6 : ctx.kind === "daily" ? 0.8 : ctx.kind === "bossRush" ? 0.5 : ctx.kind === "endless" ? 0.4 : 1;
      const { save: applied, report } = applyBattleResult(save, {
        won,
        enemy: enc,
        stats: state.stats,
        potionsLeft: state.potions,
        nodeId: ctx.kind === "campaign" ? ctx.nodeId : undefined,
        rewardFactor: factor,
        damageByWord: state.stats.bestWord ? { [state.stats.bestWord]: state.stats.bestDamage } : {},
      });
      let next = applied;
      const modes = { ...next.modes };
      if (ctx.kind === "arena" && won) modes.arenaWins += 1;
      if (ctx.kind === "daily") {
        const score = dailyScore(won, state.stats.damageDealt, state.turn);
        modes.daily = modes.daily.date === ctx.date ? { date: ctx.date, score: Math.max(modes.daily.score, score), completed: modes.daily.completed || won } : { date: ctx.date, score, completed: won };
      }
      if (ctx.kind === "bossRush" && won) modes.bossRushBest = Math.max(modes.bossRushBest, ctx.index + 1);
      if (ctx.kind === "endless" && won) modes.endlessBest = Math.max(modes.endlessBest, ctx.wave);
      next = { ...next, modes };
      persist(next);
      if (report.levelUp) audio.play("levelUp");
      const title = ctx.kind === "campaign" && NODE_BY_ID[ctx.nodeId]?.kind === "boss" ? BOSS_TITLE[NODE_BY_ID[ctx.nodeId].chapterId] : rankName(enc.archetypeId, enc.rank);
      setScreen({ name: "result", ctx, won, report, enemy: { name: title, assetId: ENEMY_BY_ID[enc.archetypeId].assetId, rank: enc.rank }, words: state.stats.words, heroHp: state.hero.hp });
    },
    [save, persist],
  );

  if (!save) {
    return <div className="grid min-h-[60vh] place-items-center rounded-3xl bg-[#1b1230] text-[#fff3d6]">Đang mở cuốn sách phiêu lưu…</div>;
  }

  const mark = (word: string, as: "unknown" | "mastered" | "none") => persist(markWord(save, word, as));
  const goMap = () => setScreen({ name: "map" });

  /* ---------- nội dung theo màn hình ---------- */
  let content: React.ReactNode = null;
  if (screen.name === "menu") {
    content = (
      <MainMenu
        save={save}
        t={t}
        onAction={(a) => {
          audio.play("click");
          if (a === "new") {
            const hasProgress = save.stats.battles > 0;
            if (hasProgress && !window.confirm("Bắt đầu hành trình mới? Tiến trình hiện tại sẽ được giữ làm bản sao lưu (khôi phục được trong Cài đặt).")) return;
            void manager.current?.reset(save.player.name).then((fresh) => {
              setSave(fresh);
              setHasBackup(true);
              queuePush(fresh);
              setScreen({ name: "map" });
            });
          } else if (a === "continue") {
            const chapter = currentChapter(save);
            const node = nextNode(save, chapter);
            if (node && node.kind !== "treasure") void startBattle({ kind: "campaign", nodeId: node.id });
            else goMap();
          } else if (a === "map") goMap();
          else if (a === "arena") void startBattle({ kind: "arena", seed: `arena-${Date.now()}` });
          else if (a === "modes") setScreen({ name: "modes" });
          else if (a === "achievements") setScreen({ name: "collection", tab: "achievements" });
          else if (a === "collection") setScreen({ name: "collection", tab: "bestiary" });
          else if (a === "inventory") setScreen({ name: "inventory" });
          else if (a === "learning") setScreen({ name: "learning" });
          else setScreen({ name: "settings" });
        }}
      />
    );
  } else if (screen.name === "map") {
    content = <CampaignMap save={save} t={t} onBack={() => setScreen({ name: "menu" })} onPlay={playNode} />;
  } else if (screen.name === "modes") {
    content = (
      <ModesScreen
        save={save}
        t={t}
        onBack={() => setScreen({ name: "menu" })}
        onStart={(mode: ModeInfo["id"]) => {
          if (mode === "wordMaster") {
            const seed = `wm-${Date.now()}`;
            void ensureDict().then((d) => d && setScreen({ name: "wordMaster", seed }));
          }
          else if (mode === "arena") void startBattle({ kind: "arena", seed: `arena-${Date.now()}` });
          else if (mode === "daily") void startBattle({ kind: "daily", date: todayKey() });
          else if (mode === "bossRush") void startBattle({ kind: "bossRush", index: 0 });
          else void startBattle({ kind: "endless", wave: 1, runSeed: `endless-${Date.now()}` });
        }}
      />
    );
  } else if (screen.name === "wordMaster" && dict) {
    content = (
      <WordMaster
        dict={dict}
        t={t}
        best={save.modes.wordMasterBest}
        seed={screen.seed}
        onBack={() => setScreen({ name: "modes" })}
        onFinish={(score, words) => persist(recordWords({ ...save, modes: { ...save.modes, wordMasterBest: Math.max(save.modes.wordMasterBest, score) }, stats: { ...save.stats, wordsPlayed: save.stats.wordsPlayed + words.length } }, words))}
      />
    );
  } else if (screen.name === "inventory") {
    content = (
      <InventoryScreen
        save={save}
        t={t}
        message={shopMessage}
        onBack={() => {
          setShopMessage(null);
          setScreen({ name: "menu" });
        }}
        onEquip={(slot, id) => persist(equip(save, slot, id))}
        onBuyPotion={(id: PotionId) => {
          const r = buyPotion(save, id);
          if (r.ok) {
            audio.play("potion");
            persist(r.save);
          }
          setShopMessage(r.ok ? "Đã mua." : (r.reason ?? null));
        }}
        onBuyTreasure={(id) => {
          const r = buyTreasure(save, id);
          if (r.ok) persist(r.save);
          setShopMessage(r.ok ? `Đã mua ${TREASURE_BY_ID[id].name}.` : (r.reason ?? null));
        }}
      />
    );
  } else if (screen.name === "collection") {
    content = <CollectionScreen key={screen.tab} save={save} t={t} initialTab={screen.tab} onBack={() => setScreen({ name: "menu" })} />;
  } else if (screen.name === "learning") {
    content = <LearningScreen save={save} t={t} onBack={() => setScreen({ name: "menu" })} onMark={mark} />;
  } else if (screen.name === "settings") {
    content = (
      <SettingsScreen
        save={save}
        t={t}
        persistent={persistent}
        hasBackup={hasBackup}
        onBack={() => setScreen({ name: "menu" })}
        onChange={(settings) => {
          persist({ ...save, settings });
          audio.configure(settings);
          if (settings.music) audio.startMusic();
        }}
        onReset={() => {
          if (!window.confirm("Xoá tiến trình và chơi lại từ đầu? Bản hiện tại được giữ làm bản sao lưu (khôi phục được).")) return;
          void manager.current?.reset(save.player.name).then((fresh) => {
            setSave(fresh);
            setHasBackup(true);
            queuePush(fresh);
            setNotice("Đã bắt đầu lại. Có thể khôi phục tiến trình cũ bằng nút Khôi phục bản sao lưu.");
          });
        }}
        onExport={() => {
          const blob = new Blob([manager.current!.exportJson(save)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `word-quest-save-${todayKey()}.json`;
          a.click();
          URL.revokeObjectURL(url);
        }}
        onImport={(file) => {
          void file
            .text()
            .then((text) => manager.current!.importJson(text))
            .then((imported) => {
              setSave(imported);
              queuePush(imported);
              setNotice("Đã nhập bản lưu.");
            })
            .catch((e: unknown) => setNotice(`Không nhập được: ${e instanceof Error ? e.message : String(e)}`));
        }}
        onRestore={() => {
          if (!window.confirm("Khôi phục bản sao lưu? Bản hiện tại sẽ trở thành bản sao lưu mới.")) return;
          void manager.current?.restoreBackup().then((restored) => {
            if (restored) {
              setSave(restored);
              queuePush(restored);
              setNotice("Đã khôi phục bản sao lưu.");
            }
          });
        }}
      />
    );
  } else if (screen.name === "battle" && dict) {
    const ctx = screen.ctx;
    content = (
      <BattleScreen
        key={screen.key}
        setup={screen.setup}
        dict={dict}
        t={t}
        reduced={reduced}
        theme={screen.theme}
        enemyTitle={screen.title}
        heroExp={{ level: save.player.level, exp: save.player.exp }}
        modeLabel={ctx.kind === "campaign" ? `${MODE_LABEL.campaign} · ${CHAPTER_BY_ID[NODE_BY_ID[ctx.nodeId].chapterId].name}` : ctx.kind === "endless" ? `${MODE_LABEL.endless} · đợt ${ctx.wave}` : ctx.kind === "bossRush" ? `${MODE_LABEL.bossRush} · boss ${ctx.index + 1}` : MODE_LABEL[ctx.kind]}
        onFinish={(state) => finishBattle(ctx, state)}
        onQuit={() => {
          if (window.confirm("Bỏ trận này? Bình thuốc đã dùng không được hoàn lại.")) setScreen(ctx.kind === "campaign" ? { name: "map" } : { name: "modes" });
        }}
      />
    );
  } else if (screen.name === "result") {
    const { ctx, won, report } = screen;
    const back = () => setScreen(ctx.kind === "campaign" ? { name: "map" } : ctx.kind === "arena" ? { name: "menu" } : { name: "modes" });
    let nextLabel: string | null = null;
    let onNext = back;
    if (won && ctx.kind === "campaign") {
      const node = NODE_BY_ID[ctx.nodeId];
      const chapter = report.chapterCompleted ? CHAPTER_BY_ID[save.campaign.currentChapterId] : CHAPTER_BY_ID[node.chapterId];
      const following = chapter ? nextNode(save, chapter) : null;
      if (following) {
        nextLabel = following.kind === "treasure" ? t("openChest") : report.chapterCompleted ? `Chương ${chapter.index}: ${chapter.name}` : t("nextBattle");
        onNext = () => playNode(following);
      }
    } else if (won && ctx.kind === "arena") {
      nextLabel = "Đấu tiếp";
      onNext = () => void startBattle({ kind: "arena", seed: `arena-${Date.now()}` });
    } else if (won && ctx.kind === "bossRush" && bossRushQueue(save)[ctx.index + 1]) {
      nextLabel = "Boss tiếp theo";
      onNext = () => void startBattle({ kind: "bossRush", index: ctx.index + 1, hp: screen.heroHp });
    } else if (won && ctx.kind === "endless") {
      nextLabel = `Đợt ${ctx.wave + 1}`;
      onNext = () => void startBattle({ kind: "endless", wave: ctx.wave + 1, hp: screen.heroHp, runSeed: ctx.runSeed });
    }
    const progress = campaignProgress(save);
    content = won ? (
      <VictoryScreen report={report} save={save} t={t} enemy={screen.enemy} words={screen.words} nextLabel={nextLabel} onNext={onNext} onMap={back} onMark={mark} reduced={reduced} />
    ) : (
      <DefeatScreen
        t={t}
        save={save}
        enemyName={screen.enemy.name}
        words={screen.words}
        progressLabel={ctx.kind === "campaign" ? `${progress.chapters}/30 chương, ${progress.percent}%` : ctx.kind === "endless" ? `đợt ${ctx.wave} (kỷ lục ${save.modes.endlessBest})` : ctx.kind === "bossRush" ? `boss ${ctx.index + 1} (kỷ lục ${save.modes.bossRushBest})` : MODE_LABEL[ctx.kind]}
        onRetry={() => void startBattle(ctx.kind === "bossRush" ? { kind: "bossRush", index: 0 } : ctx.kind === "endless" ? { kind: "endless", wave: 1, runSeed: `endless-${Date.now()}` } : ctx)}
        onMap={back}
        onMark={mark}
      />
    );
  } else if (screen.name === "chest") {
    content = (
      <Parchment className={cx("mx-auto max-w-lg space-y-3 text-center", css.fadeIn)}>
        <p className="font-serif text-3xl font-black text-[#8a6410]">Rương báu!</p>
        <p className="font-bold">+{screen.report.gold} vàng</p>
        {screen.report.treasures.map((id) => {
          const tr = TREASURE_BY_ID[id];
          return (
            <div key={id} className={cx("flex items-center gap-2 rounded-xl border-2 border-amber-500 bg-white/70 p-2 text-left", css.burst)}>
              <TreasureIcon icon={tr.icon} color={tr.color} className="h-9 w-9" />
              <div>
                <p className="font-bold">{tr.name}</p>
                <p className="text-xs">{tr.description}</p>
              </div>
            </div>
          );
        })}
        <div className="flex flex-wrap justify-center gap-2">
          {(Object.entries(screen.report.potions) as [PotionId, number][]).filter(([, n]) => n > 0).map(([id, n]) => (
            <span key={id} className="flex items-center gap-1 rounded-lg bg-white/70 px-2 py-1 text-sm font-bold">
              <PotionIcon potion={id} className="h-5 w-5" /> {id} ×{n}
            </span>
          ))}
        </div>
        <GameButton tone="gold" onClick={goMap}>
          {t("backToMap")}
        </GameButton>
      </Parchment>
    );
  } else {
    content = <Parchment>{t("loadingDictionary")}</Parchment>;
  }

  return (
    <div className={cx("rounded-3xl bg-gradient-to-b from-[#1b1230] via-[#2a1c44] to-[#3b2614] p-3 shadow-xl sm:p-5", reduced && css.reduced)}>
      {notice && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border-2 border-amber-400 bg-amber-100 p-3 text-sm text-amber-950">
          <span className="flex-1">{notice}</span>
          <button type="button" className="font-bold" onClick={() => setNotice(null)} aria-label="Đóng">
            ✕
          </button>
        </div>
      )}
      {dictError && (
        <div className="mb-3 rounded-xl border-2 border-red-400 bg-red-100 p-3 text-sm text-red-900">
          {dictError}.{" "}
          <button type="button" className="font-bold underline" onClick={() => void ensureDict()}>
            Thử lại
          </button>
        </div>
      )}
      {conflict ? (
        <ConflictChooser local={conflict.local} cloud={conflict.cloud} onPick={(keep) => void resolveConflict(keep)} />
      ) : (screen.name === "battle" || screen.name === "wordMaster") && !dict ? (
        <Parchment>{t("loadingDictionary")}</Parchment>
      ) : (
        content
      )}
      {!persistent && screen.name === "menu" && <p className="mt-3 text-center text-xs text-amber-200">Trình duyệt đang chặn IndexedDB: tiến trình chỉ giữ tới khi đóng tab.</p>}
      {screen.name === "menu" && (
        <p className="mt-3 text-center text-xs text-[#f2e3c2]/70" role="status">
          {cloud === "synced" ? "☁ Tiến trình đã lưu vào tài khoản, chơi tiếp được trên mọi thiết bị." : cloud === "syncing" ? "☁ Đang đồng bộ với tài khoản…" : "☁ Chưa đồng bộ được với tài khoản (mất mạng?). Tiến trình vẫn lưu trên máy này và sẽ tự đồng bộ lại."}
        </p>
      )}
      <p className="mt-4 text-center text-[10px] text-[#f2e3c2]/50">
        365 Word Quest — trò chơi nguyên bản của IT Tool Hub, lấy cảm hứng từ thể loại Word Puzzle RPG; không liên kết với Electronic Arts / PopCap. Từ điển: ENABLE (public domain) · WordNet 3.0 (Princeton).
      </p>
    </div>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString("vi-VN", { hour12: false });

/** Hai bản lưu khác nhau (thường do đã chơi trên hai máy trước khi có đồng bộ): người chơi chọn giữ bản nào. */
function ConflictChooser({ local, cloud, onPick }: { local: SaveData; cloud: SaveData; onPick: (keep: "local" | "cloud") => void }) {
  const options = [
    { keep: "local" as const, title: "Bản trên máy này", save: local },
    { keep: "cloud" as const, title: "Bản trên tài khoản", save: cloud },
  ];
  return (
    <Parchment className={cx("mx-auto max-w-2xl space-y-4", css.fadeIn)}>
      <div className="text-center">
        <p className="font-serif text-2xl font-black text-[#8a6410]">Chọn tiến trình để chơi tiếp</p>
        <p className="mt-1 text-sm">Máy này và tài khoản của bạn đang có hai tiến trình khác nhau. Bản không chọn sẽ được giữ làm bản sao lưu, khôi phục được trong Cài đặt.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map(({ keep, title, save }) => {
          const s = saveSummary(save);
          return (
            <div key={keep} className="flex flex-col gap-2 rounded-xl border-2 border-[#b08a4a] bg-white/70 p-3">
              <p className="font-bold">{title}</p>
              <ul className="flex-1 space-y-0.5 text-sm">
                <li>Cấp {s.level} · {s.gold} vàng</li>
                <li>{s.nodes} ải đã qua · {s.battles} trận</li>
                <li>{s.words} từ trong sổ từ vựng</li>
                <li className="text-xs opacity-75">Lưu lúc {when(s.savedAt)}</li>
              </ul>
              <GameButton tone={keep === "cloud" ? "gold" : "primary"} onClick={() => onPick(keep)}>
                Dùng bản này
              </GameButton>
            </div>
          );
        })}
      </div>
    </Parchment>
  );
}
