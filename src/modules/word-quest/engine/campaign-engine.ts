// Campaign engine: mở khoá chương / trận, tiến độ chiến dịch. Thuần, đọc trên bản lưu.
import { BOOKS, CHAPTER_BY_ID, CHAPTERS_DATA, NODE_BY_ID } from "../data/campaign";
import type { SaveData } from "../storage/save-schema";
import type { BattleNode, Chapter } from "../types";

export const isNodeCleared = (save: SaveData, nodeId: string) => !!save.campaign.completedNodes[nodeId];

export const isChapterCompleted = (save: SaveData, chapter: Chapter) => chapter.nodes.every((n) => isNodeCleared(save, n.id));

/** Chương mở khi chương trước đã hoàn thành (chương 1 luôn mở). */
export function isChapterUnlocked(save: SaveData, chapter: Chapter): boolean {
  return chapter.unlockCondition.every((id) => {
    const prev = CHAPTER_BY_ID[id];
    return !!prev && isChapterCompleted(save, prev);
  });
}

/** Trận mở khi chương mở và trận trước trong chương đã qua. */
export function isNodeUnlocked(save: SaveData, node: BattleNode): boolean {
  const chapter = CHAPTER_BY_ID[node.chapterId];
  return !!chapter && isChapterUnlocked(save, chapter) && node.unlockCondition.every((id) => isNodeCleared(save, id));
}

export function nextNode(save: SaveData, chapter: Chapter): BattleNode | null {
  return chapter.nodes.find((n) => !isNodeCleared(save, n.id) && isNodeUnlocked(save, n)) ?? null;
}

/** Chương nên chơi tiếp: chương mở đầu tiên chưa hoàn thành (hoặc chương cuối nếu đã phá đảo). */
export function currentChapter(save: SaveData): Chapter {
  return CHAPTERS_DATA.find((c) => isChapterUnlocked(save, c) && !isChapterCompleted(save, c)) ?? CHAPTERS_DATA[CHAPTERS_DATA.length - 1];
}

export function campaignProgress(save: SaveData) {
  const nodes = CHAPTERS_DATA.flatMap((c) => c.nodes);
  const clearedNodes = nodes.filter((n) => isNodeCleared(save, n.id)).length;
  const chapters = CHAPTERS_DATA.filter((c) => isChapterCompleted(save, c)).length;
  return {
    chapters,
    totalChapters: CHAPTERS_DATA.length,
    nodes: clearedNodes,
    totalNodes: nodes.length,
    percent: Math.round((clearedNodes / nodes.length) * 100),
    books: BOOKS.map((b) => {
      const list = CHAPTERS_DATA.filter((c) => c.bookId === b.id);
      return { id: b.id, completed: list.filter((c) => isChapterCompleted(save, c)).length, total: list.length };
    }),
  };
}

export const nodeById = (id: string) => NODE_BY_ID[id];
export const chapterById = (id: string) => CHAPTER_BY_ID[id];
