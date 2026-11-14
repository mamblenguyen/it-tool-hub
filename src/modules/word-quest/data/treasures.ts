// Vật phẩm (treasure) nguyên bản của 365 Word Quest. Trang bị tối đa 3 món. Hiệu ứng tính ở engine/treasure-engine.ts.
// `unlock` mô tả cách nhận (phần thưởng chương / rương trên bản đồ / cửa hàng) — khớp với data/campaign.ts.
import type { Treasure } from "../types";

export const TREASURES: Treasure[] = [
  { id: "oak-quill", name: "Oak Quill", description: "Bút lông gỗ sồi của người học việc: mọi từ mạnh thêm 10%.", rarity: "common", category: "attack", effects: [{ type: "attackPct", value: 0.1 }], unlock: "Hoàn thành chương 1", icon: "quill", color: "#a47148" },
  { id: "leather-cover", name: "Leather Cover", description: "Bìa sách da dày: +2 phòng thủ.", rarity: "common", category: "defense", effects: [{ type: "defense", value: 2 }], unlock: "Rương chương 2", icon: "shield", color: "#8b5a2b" },
  { id: "dewdrop-charm", name: "Dewdrop Charm", description: "Hồi 3 máu mỗi lượt.", rarity: "common", category: "healing", effects: [{ type: "regen", value: 3 }], unlock: "Hoàn thành chương 3", icon: "amulet", color: "#57c7ff" },
  { id: "vowel-bell", name: "Vowel Bell", description: "Từ có chữ A, E, I, O, U mạnh thêm 4% mỗi nguyên âm.", rarity: "common", category: "letters", effects: [{ type: "letterBonus", letters: "aeiou", pct: 0.04 }], unlock: "Rương chương 4", icon: "bell", color: "#f6d32d" },
  { id: "scholar-lens", name: "Scholar's Lens", description: "Gợi ý từ hay nhất trên bảng, 3 lần mỗi trận.", rarity: "rare", category: "vocabulary", effects: [{ type: "hints", perBattle: 3 }], unlock: "Hoàn thành chương 5", icon: "lens", color: "#9ec5ff" },
  { id: "ember-glove", name: "Ember Glove", description: "Từ có F, H, R mang hệ lửa.", rarity: "rare", category: "special", effects: [{ type: "elementOnLetters", letters: "fhr", element: "fire" }], unlock: "Rương chương 6", icon: "glove", color: "#ff7b39" },
  { id: "long-tale", name: "Long Tale Bookmark", description: "Từ từ 6 chữ trở lên mạnh thêm 25%.", rarity: "rare", category: "damage", effects: [{ type: "longWordPct", minLength: 6, pct: 0.25 }], unlock: "Hoàn thành chương 8", icon: "bookmark", color: "#c061cb" },
  { id: "antidote-ring", name: "Antidote Ring", description: "Miễn nhiễm độc và bỏng.", rarity: "rare", category: "resist", effects: [{ type: "resist", statuses: ["poison", "burn"] }], unlock: "Rương chương 9", icon: "ring", color: "#33d17a" },
  { id: "gem-loupe", name: "Gem Loupe", description: "Từ 4 chữ có 35% cơ hội tạo ngọc Amethyst.", rarity: "rare", category: "letters", effects: [{ type: "gemChance", value: 0.35 }], unlock: "Hoàn thành chương 10", icon: "lens", color: "#9b5de5" },
  { id: "warden-mail", name: "Warden Mail", description: "+4 phòng thủ, +20 máu tối đa.", rarity: "epic", category: "defense", effects: [{ type: "defense", value: 4 }, { type: "maxHp", value: 20 }], unlock: "Hoàn thành chương 12", icon: "armor", color: "#77767b" },
  { id: "silver-tongue", name: "Silver Tongue", description: "Chữ bạc (B C F H K M P V W Y) cộng 6% mỗi chữ.", rarity: "epic", category: "letters", effects: [{ type: "letterBonus", letters: "bcfhkmpvwy", pct: 0.06 }], unlock: "Rương chương 14", icon: "tongue", color: "#c0bfbc" },
  { id: "hawk-feather", name: "Hawk Feather", description: "+12% tỉ lệ chí mạng.", rarity: "epic", category: "attack", effects: [{ type: "critChance", value: 0.12 }], unlock: "Hoàn thành chương 15", icon: "feather", color: "#e5a50a" },
  { id: "vampire-fang", name: "Vampiric Fang", description: "Hồi máu bằng 12% sát thương gây ra.", rarity: "epic", category: "healing", effects: [{ type: "lifeSteal", pct: 0.12 }], unlock: "Rương chương 17", icon: "fang", color: "#a51d2d" },
  { id: "thorn-binding", name: "Thorn Binding", description: "Phản lại 25% sát thương nhận vào.", rarity: "epic", category: "defense", effects: [{ type: "thorns", pct: 0.25 }], unlock: "Hoàn thành chương 18", icon: "thorns", color: "#26a269" },
  { id: "first-light", name: "First Light Sigil", description: "Từ đầu tiên của mỗi trận mạnh gấp đôi.", rarity: "epic", category: "damage", effects: [{ type: "firstStrike", pct: 1 }], unlock: "Rương chương 20", icon: "sun", color: "#ffd166" },
  { id: "alchemist-belt", name: "Alchemist Belt", description: "Bình thuốc hồi máu mạnh thêm 50%.", rarity: "rare", category: "healing", effects: [{ type: "potionPower", pct: 0.5 }], unlock: "Cửa hàng (sau chương 11)", icon: "belt", color: "#865e3c" },
  { id: "rune-of-clarity", name: "Rune of Clarity", description: "Miễn nhiễm choáng, giảm sức mạnh và suy yếu.", rarity: "legendary", category: "resist", effects: [{ type: "resist", statuses: ["stun", "powerDown", "weakness", "freeze"] }], unlock: "Hoàn thành chương 22", icon: "rune", color: "#62a0ea" },
  { id: "lexicon-crown", name: "Lexicon Crown", description: "+20% sát thương, từ 7 chữ hồi 10% máu.", rarity: "legendary", category: "special", effects: [{ type: "attackPct", value: 0.2 }, { type: "healOnWord", minLength: 7, pct: 0.1 }], unlock: "Hoàn thành chương 25", icon: "crown", color: "#f5c211" },
  { id: "starfall-codex", name: "Starfall Codex", description: "Từ từ 8 chữ mạnh thêm 50%, +8% chí mạng.", rarity: "legendary", category: "damage", effects: [{ type: "longWordPct", minLength: 8, pct: 0.5 }, { type: "critChance", value: 0.08 }], unlock: "Rương chương 27", icon: "codex", color: "#3584e4" },
  { id: "dawnheart", name: "Dawnheart", description: "+40 máu tối đa, hồi 5 máu mỗi lượt, miễn nhiễm độc.", rarity: "legendary", category: "healing", effects: [{ type: "maxHp", value: 40 }, { type: "regen", value: 5 }, { type: "resist", statuses: ["poison"] }], unlock: "Hoàn thành chương 29", icon: "heart", color: "#ff6b8b" },
];

export const TREASURE_BY_ID = Object.fromEntries(TREASURES.map((t) => [t.id, t])) as Record<string, Treasure>;

/** Vật phẩm bán ở cửa hàng: (id, giá, chương cần hoàn thành để mở bán) */
export const SHOP_TREASURES: { id: string; price: number; requiresChapter: number }[] = [{ id: "alchemist-belt", price: 400, requiresChapter: 11 }];
