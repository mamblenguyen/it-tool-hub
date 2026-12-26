// Đồng bộ bản lưu giữa các thiết bị (thuần, không đụng mạng hay IndexedDB).
// Mỗi thiết bị nhớ "synced": savedAt của bản gần nhất mà nó biết chắc trùng với bản trên tài khoản.
// Nhờ vậy phân biệt được ba trường hợp:
//   - chỉ tài khoản đổi (thiết bị khác vừa chơi)  → lấy bản trên tài khoản;
//   - chỉ máy này đổi (chơi lúc mất mạng)         → đẩy bản trên máy lên;
//   - cả hai cùng đổi (chơi trên hai máy trước khi có đồng bộ, hoặc cùng lúc) → hỏi người chơi giữ bản nào.
import type { SaveData } from "./save-schema";

export type SyncInput = {
  local: SaveData;
  /** máy này chưa từng có bản lưu (vừa tạo mới khi mở game) */
  localIsNew: boolean;
  cloud: SaveData | null;
  /** savedAt của lần đồng bộ thành công gần nhất trên máy này; null nếu chưa từng đồng bộ */
  synced: string | null;
};

export type SyncDecision = { action: "keep-local"; push: boolean } | { action: "use-cloud" } | { action: "ask" };

export function decideSync({ local, localIsNew, cloud, synced }: SyncInput): SyncDecision {
  if (!cloud) return { action: "keep-local", push: !localIsNew };
  if (cloud.savedAt === local.savedAt) return { action: "keep-local", push: false };
  if (localIsNew) return { action: "use-cloud" };
  if (synced !== null && local.savedAt === synced) return { action: "use-cloud" };
  if (synced !== null && cloud.savedAt === synced) return { action: "keep-local", push: true };
  return { action: "ask" };
}

/** Tóm tắt để người chơi so hai bản khi phải chọn. */
export function saveSummary(save: SaveData) {
  return {
    level: save.player.level,
    gold: save.player.gold,
    battles: save.stats.battles,
    nodes: Object.keys(save.campaign.completedNodes).length,
    words: Object.keys(save.learning.words).length,
    savedAt: save.savedAt,
  };
}
