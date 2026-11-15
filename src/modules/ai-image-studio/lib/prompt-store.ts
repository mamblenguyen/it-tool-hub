"use client";
// Prompt yêu thích: lưu theo tài khoản (bảng UserToolData, khoá "prompts") + bản đệm trên trình duyệt để dùng khi mất mạng.
import { createSyncedStore } from "@/core/synced-store";

export type SavedPrompt = { id: string; title: string; prompt: string; negative: string; category: string; createdAt: string };
export type PromptData = { updatedAt: string; items: SavedPrompt[] };

export const MAX_SAVED_PROMPTS = 100;
export const promptStore = createSyncedStore({ tool: "ai-image-studio", key: "prompts", storageKey: "ai-image-studio:prompts" });

export function parsePrompts(raw: string): SavedPrompt[] {
  try {
    const data = JSON.parse(raw) as Partial<PromptData>;
    return Array.isArray(data.items)
      ? data.items.filter((x): x is SavedPrompt => !!x && typeof x.id === "string" && typeof x.prompt === "string").map((x) => ({ ...x, title: String(x.title ?? ""), negative: String(x.negative ?? ""), category: String(x.category ?? "") }))
      : [];
  } catch {
    return [];
  }
}

export function writePrompts(items: SavedPrompt[]) {
  promptStore.write(JSON.stringify({ updatedAt: new Date().toISOString(), items: items.slice(0, MAX_SAVED_PROMPTS) } satisfies PromptData));
}
