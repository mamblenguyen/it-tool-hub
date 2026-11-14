// Ngọc: xuất hiện trên ô chữ sau khi người chơi ghép một từ dài. Dùng ô có ngọc trong từ → cộng giá trị + hiệu ứng riêng.
// Mỗi ngọc có hiệu ứng KHÁC NHAU (thiết kế riêng của 365 Word Quest). Hiệu ứng thực thi ở engine/gem-engine.ts.
import type { Gem, GemId } from "../types";

export const GEMS: Record<GemId, Gem> = {
  amethyst: { id: "amethyst", name: "Amethyst", color: "#9b5de5", bonusValue: 0.5, element: "light", effect: "Hồi 8% máu tối đa cho người chơi.", minWordLength: 5 },
  emerald: { id: "emerald", name: "Emerald", color: "#2ec27e", bonusValue: 1, element: "poison", effect: "Gây độc cho quái: mất máu mỗi lượt trong 3 lượt.", minWordLength: 6 },
  garnet: { id: "garnet", name: "Garnet", color: "#e01b24", bonusValue: 1.25, element: "fire", effect: "Thiêu đốt quái 2 lượt (mạnh hơn độc, ngắn hơn).", minWordLength: 7 },
  sapphire: { id: "sapphire", name: "Sapphire", color: "#1c71d8", bonusValue: 1.5, element: "ice", effect: "Đóng băng quái: quái mất 1 lượt.", minWordLength: 8 },
  ruby: { id: "ruby", name: "Ruby", color: "#c01c28", bonusValue: 2, element: "fire", effect: "Cường hoá: 3 lượt tiếp theo mạnh thêm 40%.", minWordLength: 9 },
  crystal: { id: "crystal", name: "Crystal", color: "#62d0ff", bonusValue: 2.5, element: "light", effect: "Thanh tẩy người chơi và làm quái choáng 1 lượt.", minWordLength: 10 },
  diamond: { id: "diamond", name: "Diamond", color: "#e8f1ff", bonusValue: 3, element: "light", effect: "Từ này mạnh thêm 50% và tạo khiên 3 lượt.", minWordLength: 12 },
};

/** Ngọc tốt nhất có thể tạo ra từ một từ dài `letters` chữ (null nếu từ quá ngắn). */
export function gemForLength(letters: number): GemId | null {
  const order: GemId[] = ["diamond", "crystal", "ruby", "sapphire", "garnet", "emerald", "amethyst"];
  return order.find((id) => letters >= GEMS[id].minWordLength) ?? null;
}
