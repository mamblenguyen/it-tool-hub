// Thành tích của 365 Word Quest. Điều kiện kiểm tra trên bản lưu (sau mỗi trận / phần thưởng) — engine/progression-engine.ts.
import type { SaveData } from "../storage/save-schema";

export interface Achievement {
  id: string;
  name: string;
  description: string;
  check: (save: SaveData) => boolean;
}

const cleared = (save: SaveData, chapterId: string) => save.campaign.claimed.includes(`chapter:${chapterId}`);
const defeated = (save: SaveData) => Object.values(save.stats.enemiesDefeated).reduce((a, b) => a + b, 0);

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-blood", name: "Trang đầu tiên", description: "Thắng trận đầu tiên.", check: (s) => s.stats.wins >= 1 },
  { id: "wordsmith", name: "Thợ chữ", description: "Ghép 100 từ.", check: (s) => s.stats.wordsPlayed >= 100 },
  { id: "lexicographer", name: "Nhà từ điển học", description: "Ghép 1.000 từ.", check: (s) => s.stats.wordsPlayed >= 1000 },
  { id: "long-word", name: "Từ dài", description: "Ghép một từ từ 7 chữ trở lên.", check: (s) => s.stats.longestWord.length >= 7 },
  { id: "epic-word", name: "Sử thi", description: "Ghép một từ từ 10 chữ trở lên.", check: (s) => s.stats.longestWord.length >= 10 },
  { id: "heavy-hitter", name: "Đòn chí tử", description: "Gây 100 sát thương bằng một từ.", check: (s) => s.stats.bestDamage >= 100 },
  { id: "gem-collector", name: "Thợ ngọc", description: "Dùng 25 ô có ngọc.", check: (s) => s.stats.gemsUsed >= 25 },
  { id: "book-1", name: "The Enchanted Realm", description: "Hoàn thành Book I.", check: (s) => cleared(s, "ch-10") },
  { id: "book-2", name: "The Lost Kingdom", description: "Hoàn thành Book II.", check: (s) => cleared(s, "ch-20") },
  { id: "book-3", name: "The Final Prophecy", description: "Hoàn thành Book III — phá đảo chiến dịch.", check: (s) => cleared(s, "ch-30") },
  { id: "level-10", name: "Học giả", description: "Đạt cấp 10.", check: (s) => s.player.level >= 10 },
  { id: "level-25", name: "Đại học giả", description: "Đạt cấp 25.", check: (s) => s.player.level >= 25 },
  { id: "hunter", name: "Thợ săn", description: "Đánh bại 50 đối thủ.", check: (s) => defeated(s) >= 50 },
  { id: "bestiary", name: "Bách khoa quái vật", description: "Đánh bại cả 10 loại đối thủ.", check: (s) => Object.keys(s.stats.enemiesDefeated).length >= 10 },
  { id: "collector", name: "Nhà sưu tầm", description: "Sở hữu 10 vật phẩm.", check: (s) => s.inventory.treasures.length >= 10 },
  { id: "vocabulary", name: "Vốn từ phong phú", description: "Dùng 300 từ khác nhau.", check: (s) => Object.keys(s.learning.words).length >= 300 },
  { id: "arena", name: "Đấu sĩ", description: "Thắng 10 trận Đấu trường.", check: (s) => s.modes.arenaWins >= 10 },
  { id: "endless", name: "Bền bỉ", description: "Vượt 10 đợt ở Endless Battle.", check: (s) => s.modes.endlessBest >= 10 },
];
