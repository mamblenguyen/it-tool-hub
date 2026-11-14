// Chiến dịch nguyên bản của 365 Word Quest: 3 Book × 10 Chapter. Mỗi chương soạn riêng: danh sách trận (quái thường,
// tinh anh, rương, boss), luật đặc biệt, boss có danh hiệu riêng, phần thưởng. Thứ tự / số màn KHÔNG mô phỏng trò chơi nào khác.
//
// Ký hiệu trận: "B:<quái>" trận thường · "E:<quái>" tinh anh · "T" rương báu · "X:<quái>" boss (luôn ở cuối chương).
import type { BattleNode, Book, Chapter, NodeKind, PotionId, SpecialRule } from "../types";

export const BOOKS: Book[] = [
  { id: "book-1", index: 1, title: "The Enchanted Realm", subtitle: "Vương quốc phép thuật", themes: ["Magical Forest", "Ancient Library", "Crystal Valley", "Forgotten Temple", "Enchanted Castle"] },
  { id: "book-2", index: 2, title: "The Lost Kingdom", subtitle: "Vương quốc đã mất", themes: ["Desert Kingdom", "Ancient Ruins", "Dark Labyrinth", "Cursed City", "Lost Kingdom"] },
  { id: "book-3", index: 3, title: "The Final Prophecy", subtitle: "Lời tiên tri cuối cùng", themes: ["Frozen World", "Sky Kingdom", "Dragon Territory", "Shadow Realm", "Final Sanctuary"] },
];

type ChapterDef = {
  name: string;
  description: string;
  theme: string;
  nodes: string;
  boss: string;
  rules?: SpecialRule[];
  /** Vật phẩm khi hoàn thành chương */
  reward?: string;
  /** Vật phẩm trong rương "T" (nếu không có: rương chứa thuốc) */
  chest?: string;
  potions?: Partial<Record<PotionId, number>>;
  vowelBias?: number;
  rareBias?: number;
};

const CHAPTERS: ChapterDef[] = [
  // ---------------- BOOK I – The Enchanted Realm ----------------
  { name: "Whispering Glade", description: "Khu rừng thì thầm, nơi những chữ cái đầu tiên lạc khỏi trang sách.", theme: "Magical Forest", nodes: "B:slime B:slime B:goblin X:slime", boss: "Gelatinous Monarch", rules: ["extraVowels"], reward: "oak-quill", potions: { health: 1 } },
  { name: "Thornwood Path", description: "Con đường gai nơi yêu tinh phục kích lữ khách.", theme: "Magical Forest", nodes: "B:goblin B:slime T E:goblin X:goblin", boss: "Thornfang the Raider", chest: "leather-cover", potions: { health: 1 } },
  { name: "Dusty Stacks", description: "Những kệ sách phủ bụi của Thư viện Cổ, có người đá canh giữ.", theme: "Ancient Library", nodes: "B:slime B:golem B:witch X:golem", boss: "Shelfwarden Golem", reward: "dewdrop-charm", potions: { purify: 1 } },
  { name: "Index of Echoes", description: "Mục lục vọng lại tiếng đọc ngược của phù thuỷ.", theme: "Ancient Library", nodes: "B:witch B:golem T E:witch X:witch", boss: "Mistress of Margins", rules: ["plagueStart"], chest: "vowel-bell", potions: { health: 1 } },
  { name: "Glimmering Hollow", description: "Thung lũng pha lê lấp lánh — chữ hiếm mọc như nấm.", theme: "Crystal Valley", nodes: "B:golem B:icebeast E:mimic X:golem", boss: "Geode Colossus", rules: ["rareLetters"], reward: "scholar-lens", potions: { power: 1 } },
  { name: "Prism Falls", description: "Thác nước bảy sắc, ngọc lăn xuống từ vách đá.", theme: "Crystal Valley", nodes: "B:icebeast B:mimic T E:icebeast X:mimic", boss: "The Prism Hoarder", rules: ["gemStart"], chest: "ember-glove", potions: { health: 1 } },
  { name: "Sunken Shrine", description: "Ngôi đền chìm, rễ cây cổ thụ quấn quanh cột đá.", theme: "Forgotten Temple", nodes: "B:witch B:guardian T E:golem X:guardian", boss: "Rootbound Sentinel", rules: ["enemyRegen"], potions: { health: 2, purify: 1 } },
  { name: "Hall of Idols", description: "Sảnh tượng thần, nơi mỗi bức tượng có thể là rương giả.", theme: "Forgotten Temple", nodes: "B:mimic B:guardian E:witch X:mimic", boss: "Idol of Many Teeth", reward: "long-tale", potions: { power: 1 } },
  { name: "Moat of Mirrors", description: "Hào nước gương quanh Lâu đài Phép thuật.", theme: "Enchanted Castle", nodes: "B:goblin B:witch T E:icebeast X:witch", boss: "Mirror Hexqueen", rules: ["scarceVowels"], chest: "antidote-ring", potions: { health: 1 } },
  { name: "Throne of Ink", description: "Ngai vàng bằng mực, nơi kết thúc Book I.", theme: "Enchanted Castle", nodes: "B:golem B:goblin E:guardian E:witch X:guardian", boss: "The Ink Regent", rules: ["enemyFury"], reward: "gem-loupe", potions: { health: 2, power: 1 } },

  // ---------------- BOOK II – The Lost Kingdom ----------------
  { name: "Dune Sea", description: "Biển cát của Vương quốc Sa mạc, chữ cái chôn vùi dưới đụn cát.", theme: "Desert Kingdom", nodes: "B:goblin B:mimic T E:goblin X:goblin", boss: "Sandscourge Warlord", rules: ["scarceVowels"], potions: { health: 2 } },
  { name: "Mirage Bazaar", description: "Khu chợ ảo ảnh — món hàng đắt nhất lại biết cắn.", theme: "Desert Kingdom", nodes: "B:mimic B:witch E:mimic X:mimic", boss: "Merchant of Maws", rules: ["rareLetters"], reward: "warden-mail", potions: { power: 1 } },
  { name: "Broken Colonnade", description: "Dãy cột đổ của Tàn tích Cổ, người đá vẫn đứng gác.", theme: "Ancient Ruins", nodes: "B:golem B:goblin T E:golem X:golem", boss: "Pillar-Breaker", rules: ["lockedStart"], potions: { health: 1, purify: 1 } },
  { name: "Glyph Vault", description: "Hầm khắc chữ cổ, mỗi ký tự là một lời nguyền.", theme: "Ancient Ruins", nodes: "B:witch B:golem T E:witch X:witch", boss: "Glyphweaver", rules: ["plagueStart"], chest: "silver-tongue", potions: { health: 1 } },
  { name: "Twisting Corridors", description: "Mê cung tối: rẽ sai một lần là gặp quái tinh anh.", theme: "Dark Labyrinth", nodes: "B:goblin E:mimic B:witch E:guardian X:guardian", boss: "Minotree of the Maze", reward: "hawk-feather", potions: { health: 2 } },
  { name: "Minotaur's Library", description: "Thư viện giữa mê cung, sách tự khoá trang lại.", theme: "Dark Labyrinth", nodes: "B:golem B:icebeast T E:golem X:icebeast", boss: "Rime Keeper", rules: ["lockedStart", "enemyFury"], potions: { purify: 2 } },
  { name: "Plague Gate", description: "Cổng thành bị nguyền rủa, chữ cái nhiễm độc khắp nơi.", theme: "Cursed City", nodes: "B:witch B:shadowking T E:witch X:witch", boss: "Bishop of Blight", rules: ["plagueStart", "scarceVowels"], chest: "vampire-fang", potions: { purify: 2 } },
  { name: "Hollow Cathedral", description: "Thánh đường trống rỗng, bóng tối ngồi kín hàng ghế.", theme: "Cursed City", nodes: "B:shadowking B:mimic E:shadowking X:shadowking", boss: "The Hollow Bishop", reward: "thorn-binding", potions: { health: 2 } },
  { name: "Crown Road", description: "Con đường dẫn về Vương quốc đã mất.", theme: "Lost Kingdom", nodes: "B:goblin B:guardian T E:dragon X:guardian", boss: "Oathbreaker Treant", rules: ["enemyRegen"], potions: { health: 2, power: 1 } },
  { name: "Throne of Dust", description: "Ngai vàng phủ bụi — nơi Vua Bóng tối từng trị vì.", theme: "Lost Kingdom", nodes: "B:shadowking B:witch T E:mimic E:shadowking X:shadowking", boss: "The Dust King", rules: ["enemyFury"], chest: "first-light", potions: { health: 2, purify: 1 } },

  // ---------------- BOOK III – The Final Prophecy ----------------
  { name: "Frostbitten Steppe", description: "Thảo nguyên băng giá, gió cuốn chữ cái thành tinh thể.", theme: "Frozen World", nodes: "B:icebeast B:icebeast T E:icebeast X:icebeast", boss: "Winter's Maw", rules: ["scarceVowels"], potions: { health: 2 } },
  { name: "Glacier Archive", description: "Kho lưu trữ đóng băng, từng trang sách hoá đá.", theme: "Frozen World", nodes: "B:golem B:icebeast E:golem X:golem", boss: "Permafrost Archivist", rules: ["lockedStart"], reward: "rune-of-clarity", potions: { purify: 2 } },
  { name: "Cloudspire Steps", description: "Bậc thang lên Vương quốc trên Mây.", theme: "Sky Kingdom", nodes: "B:goblin B:finalguardian T E:witch X:witch", boss: "Stormcaller Sibyl", rules: ["extraVowels", "enemyFury"], potions: { health: 2, power: 1 } },
  { name: "Gale Court", description: "Triều đình của gió, nơi người gác thiên giới thử thách bạn.", theme: "Sky Kingdom", nodes: "B:finalguardian B:mimic E:finalguardian X:finalguardian", boss: "Herald of the Gale", rules: ["rareLetters"], potions: { health: 2 } },
  { name: "Ashen Foothills", description: "Chân núi tro tàn, lãnh thổ của loài rồng.", theme: "Dragon Territory", nodes: "B:dragon B:goblin T E:dragon X:dragon", boss: "Cinderwing", rules: ["gemStart"], reward: "lexicon-crown", potions: { health: 2 } },
  { name: "Wyrm's Hoard", description: "Kho báu của rồng cổ — rương nào cũng có răng.", theme: "Dragon Territory", nodes: "B:mimic B:dragon E:mimic E:dragon X:dragon", boss: "The Ancient Hoardwyrm", rules: ["enemyRegen"], potions: { purify: 1, power: 1 } },
  { name: "Umbral Gate", description: "Cánh cổng vào Cõi Bóng tối, ánh sáng bị nuốt chửng.", theme: "Shadow Realm", nodes: "B:shadowking B:witch T E:shadowking X:shadowking", boss: "Gatekeeper of Night", rules: ["plagueStart"], chest: "starfall-codex", potions: { health: 2 } },
  { name: "Court of Whispers", description: "Triều đình thì thầm của Vua Bóng tối.", theme: "Shadow Realm", nodes: "B:shadowking B:guardian E:witch E:shadowking X:shadowking", boss: "The Shadow King", rules: ["scarceVowels", "enemyFury"], potions: { health: 2, purify: 1 } },
  { name: "Sanctuary Approach", description: "Lối vào Thánh địa Cuối cùng, nơi cỗ máy thiên giới chờ đợi.", theme: "Final Sanctuary", nodes: "B:finalguardian B:dragon T E:finalguardian X:finalguardian", boss: "Seraph Engine", rules: ["lockedStart"], reward: "dawnheart", potions: { health: 3 } },
  { name: "The Last Page", description: "Trang cuối cùng của lời tiên tri — kết thúc mọi câu chuyện.", theme: "Final Sanctuary", nodes: "B:shadowking B:dragon E:finalguardian E:shadowking X:finalguardian", boss: "The Final Guardian", rules: ["enemyFury", "longWordBonus"], potions: { health: 3, power: 2, purify: 2 } },
];

/** Cấp quái theo chương: tăng đều để khớp đường lên cấp của người chơi (xem balance.test.ts). */
export const chapterLevel = (index: number) => 1 + Math.round((index - 1) * 1.1);

const KIND: Record<string, NodeKind> = { B: "battle", E: "elite", T: "treasure", X: "boss" };
const DIFFICULTY: Record<NodeKind, BattleNode["difficulty"]> = { battle: 1, elite: 3, treasure: 1, boss: 4 };

function buildChapter(def: ChapterDef, i: number): Chapter {
  const index = i + 1;
  const book = BOOKS[Math.floor(i / 10)];
  const id = `ch-${String(index).padStart(2, "0")}`;
  const base = chapterLevel(index);
  const tokens = def.nodes.split(/\s+/);
  let previous: string[] = [];
  const nodes: BattleNode[] = tokens.map((token, k) => {
    const [code, archetypeId] = token.split(":");
    const kind = KIND[code];
    const nodeId = `${id}-n${k + 1}`;
    const level = kind === "boss" ? base + 1 : kind === "elite" ? base + 1 : base + (k >= 2 ? 1 : 0);
    const isLast = k === tokens.length - 1;
    const node: BattleNode = {
      id: nodeId,
      chapterId: id,
      kind,
      name: kind === "boss" ? def.boss : kind === "treasure" ? "Rương báu" : kind === "elite" ? "Đối thủ tinh anh" : `Trận ${k + 1}`,
      enemy: kind === "treasure" ? null : { archetypeId, rank: kind === "boss" ? "boss" : kind === "elite" ? "elite" : "normal", level },
      difficulty: (Math.min(5, DIFFICULTY[kind] + (index > 20 ? 1 : 0)) as BattleNode["difficulty"]),
      board: { vowelBias: def.vowelBias ?? 0, rareBias: def.rareBias ?? 0 },
      specialRules: kind === "treasure" ? [] : def.rules ?? [],
      reward: {
        gold: kind === "treasure" ? 20 + index * 6 : 0, // trận đấu: vàng tính theo quái (config.enemyGold)
        treasureIds: kind === "treasure" && def.chest ? [def.chest] : isLast && def.reward ? [def.reward] : [],
        potions: kind === "treasure" && !def.chest ? { health: 1, power: index % 2 ? 1 : 0, purify: index % 2 ? 0 : 1 } : isLast ? def.potions ?? {} : {},
      },
      unlockCondition: previous,
    };
    previous = [nodeId];
    return node;
  });
  return {
    id,
    bookId: book.id,
    index,
    name: def.name,
    description: def.description,
    theme: def.theme,
    nodes,
    bossId: nodes[nodes.length - 1].enemy!.archetypeId,
    rewardIds: [def.reward, def.chest].filter((x): x is string => !!x),
    unlockCondition: index === 1 ? [] : [`ch-${String(index - 1).padStart(2, "0")}`],
    recommendedLevel: base + 1,
  };
}

export const CHAPTERS_DATA: Chapter[] = CHAPTERS.map(buildChapter);
export const CHAPTER_BY_ID = Object.fromEntries(CHAPTERS_DATA.map((c) => [c.id, c])) as Record<string, Chapter>;
export const NODE_BY_ID = Object.fromEntries(CHAPTERS_DATA.flatMap((c) => c.nodes.map((n) => [n.id, n]))) as Record<string, BattleNode>;
/** Danh hiệu boss của chương (hiển thị thay tên loài) */
export const BOSS_TITLE = Object.fromEntries(CHAPTERS.map((c, i) => [`ch-${String(i + 1).padStart(2, "0")}`, c.boss])) as Record<string, string>;
