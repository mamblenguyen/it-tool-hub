/** Sổ địa chỉ, ghi chú, đi chợ, thói quen: kiểu dữ liệu và quy tắc thuần. */
import { addDays, parseDate, toIso } from "../calculators/dates";

export type Contact = { id: string; name: string; phone: string; group: string; note: string };
export type Note = { id: string; title: string; body: string; pinned: boolean; at: string };
export type Item = { id: string; name: string; done: boolean };
export type Habit = { id: string; name: string; days: string[] };

export const CONTACT_GROUPS = ["Gia đình", "Điện, nước, mạng", "Công an, phường xã", "Y tế", "Thợ sửa", "Trường học", "Khác"] as const;
/** Giới hạn một tài liệu, thấp hơn giới hạn 256KB của máy chủ. */
export const MAX_DOC_BYTES = 240 * 1024;

export const newId = () => Math.random().toString(36).slice(2, 10);

/** Đọc mảng `field` trong JSON đã lưu; dữ liệu hỏng thì coi như trống. */
export function parseList<T>(raw: string, field: string, valid: (v: T) => boolean): T[] {
  try {
    const list = (JSON.parse(raw) as Record<string, unknown>)[field];
    return Array.isArray(list) ? (list as T[]).filter((v) => !!v && typeof v === "object" && valid(v)) : [];
  } catch {
    return [];
  }
}

export const fitsLimit = (json: string) => new TextEncoder().encode(json).length <= MAX_DOC_BYTES;

/** Số dùng cho link gọi điện: chỉ giữ chữ số và dấu + ở đầu. */
export const telHref = (phone: string) => `tel:${phone.trim().replace(/(?!^\+)\D/g, "")}`;

/** Bỏ dấu để tìm "dien luc" ra "Điện lực". */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

/** Ghi chú ghim lên trước, rồi mới sửa gần nhất. */
export const sortNotes = (notes: Note[]) => [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at));

/** Số ngày liên tiếp tính đến hôm nay; hôm nay chưa đánh dấu thì vẫn giữ chuỗi tính đến hôm qua. */
export function streak(days: string[], today: Date): number {
  const set = new Set(days);
  let d = set.has(toIso(today)) ? today : addDays(today, -1);
  let count = 0;
  while (set.has(toIso(d))) {
    count++;
    d = addDays(d, -1);
  }
  return count;
}

/** `n` ngày gần nhất, cũ trước, hôm nay cuối. */
export const lastDays = (today: Date, n: number) => Array.from({ length: n }, (_, i) => toIso(addDays(today, i - n + 1)));

export function toggleDay(days: string[], iso: string): string[] {
  if (!parseDate(iso)) return days;
  // giữ tối đa hơn một năm để không phình dữ liệu
  return days.includes(iso) ? days.filter((d) => d !== iso) : [...days, iso].sort().slice(-400);
}

export type Dish = { name: string; meal: "Sáng" | "Trưa, tối" | "Chay"; buy: string[] };
export const DISHES: Dish[] = [
  { name: "Phở bò", meal: "Sáng", buy: ["bánh phở", "thịt bò", "xương bò", "hành lá", "rau thơm"] },
  { name: "Bánh mì trứng", meal: "Sáng", buy: ["bánh mì", "trứng gà", "dưa leo", "ngò"] },
  { name: "Xôi đậu xanh", meal: "Sáng", buy: ["gạo nếp", "đậu xanh", "hành phi"] },
  { name: "Cháo thịt bằm", meal: "Sáng", buy: ["gạo", "thịt heo bằm", "hành lá", "gừng"] },
  { name: "Bún riêu", meal: "Sáng", buy: ["bún", "cua xay", "cà chua", "đậu hũ", "rau sống"] },
  { name: "Mì trứng rau", meal: "Sáng", buy: ["mì", "trứng gà", "cải ngọt"] },
  { name: "Thịt kho trứng, canh rau ngót", meal: "Trưa, tối", buy: ["thịt ba chỉ", "trứng vịt", "nước dừa", "rau ngót", "thịt bằm"] },
  { name: "Cá kho tộ, canh chua", meal: "Trưa, tối", buy: ["cá lóc", "cà chua", "thơm", "đậu bắp", "giá", "me"] },
  { name: "Gà kho gừng, rau muống xào tỏi", meal: "Trưa, tối", buy: ["thịt gà", "gừng", "rau muống", "tỏi"] },
  { name: "Sườn xào chua ngọt, canh bí đỏ", meal: "Trưa, tối", buy: ["sườn non", "cà chua", "bí đỏ", "hành lá"] },
  { name: "Đậu hũ nhồi thịt, canh cải", meal: "Trưa, tối", buy: ["đậu hũ", "thịt heo bằm", "cà chua", "cải xanh"] },
  { name: "Tôm rim, canh bầu", meal: "Trưa, tối", buy: ["tôm", "bầu", "hành lá"] },
  { name: "Bò xào cần tỏi, canh khoai mỡ", meal: "Trưa, tối", buy: ["thịt bò", "cần tây", "tỏi tây", "khoai mỡ", "tôm khô"] },
  { name: "Trứng chiên thịt, canh mồng tơi", meal: "Trưa, tối", buy: ["trứng gà", "thịt bằm", "mồng tơi", "mướp"] },
  { name: "Bún chả", meal: "Trưa, tối", buy: ["bún", "thịt nạc vai", "đu đủ xanh", "rau sống"] },
  { name: "Lẩu nấm", meal: "Trưa, tối", buy: ["nấm các loại", "bắp ngọt", "cải thảo", "mì"] },
  { name: "Đậu hũ sốt cà, canh rong biển", meal: "Chay", buy: ["đậu hũ", "cà chua", "rong biển", "nấm"] },
  { name: "Nấm kho tiêu, rau củ luộc", meal: "Chay", buy: ["nấm đùi gà", "cà rốt", "su su", "đậu que"] },
  { name: "Cà tím xào sả ớt, canh chua chay", meal: "Chay", buy: ["cà tím", "sả", "cà chua", "thơm", "đậu bắp"] },
];

/** Chọn món khác với món đang hiện. `random` truyền vào để kiểm thử được. */
export function pickDish(meal: Dish["meal"], current: string, random = Math.random): Dish {
  const pool = DISHES.filter((d) => d.meal === meal && d.name !== current);
  return pool[Math.floor(random() * pool.length)] ?? DISHES[0];
}

/** Thêm các món đồ chưa có trong danh sách (so không phân biệt hoa thường). */
export function addItems(items: Item[], names: string[], id = newId): Item[] {
  const have = new Set(items.filter((i) => !i.done).map((i) => i.name.toLowerCase()));
  const added: Item[] = [];
  for (const raw of names) {
    const name = raw.trim().slice(0, 80);
    if (!name || have.has(name.toLowerCase())) continue;
    have.add(name.toLowerCase());
    added.push({ id: id(), name, done: false });
  }
  return [...items, ...added];
}
