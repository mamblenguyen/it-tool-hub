/** Tìm xã/phường cũ và mới quanh đợt sắp xếp 2025, trên dữ liệu của provinces.open-api.vn. Thuần. */

export type OldWard = { code: number; name: string; district: string; province: string };
export type NewWard = { code: number; name: string; province: string };

type RawWard = { code: number; name: string };
type OldTree = { name: string; districts: { name: string; wards: RawWard[] }[] }[];
type NewTree = { name: string; code: number; wards: RawWard[] }[];

/** Bỏ dấu, hạ chữ thường để gõ "phuc xa" vẫn ra "Phúc Xá". */
export const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/\s+/g, " ").trim();

export const flattenOld = (tree: OldTree): OldWard[] => tree.flatMap((p) => p.districts.flatMap((d) => d.wards.map((w) => ({ code: w.code, name: w.name, district: d.name, province: p.name }))));
export const flattenNew = (tree: NewTree): NewWard[] => tree.flatMap((p) => p.wards.map((w) => ({ code: w.code, name: w.name, province: p.name })));

/** "Phường", "Xã"... đứng đầu tên; bỏ đi khi so khớp vì "Xã" bỏ dấu trùng với "Xá". */
const KIND = /^(phuong|xa|thi tran|dac khu) /;

/**
 * Mọi từ gõ vào phải có trong "tên xã + huyện + tỉnh" và ít nhất một từ nằm trong tên xã.
 * Tên xã trùng khớp đứng trước.
 */
export function searchWards<T extends { name: string; province: string; district?: string }>(list: T[], query: string, limit = 30): T[] {
  const typed = fold(query);
  if (typed.length < 2) return [];
  const q = typed.replace(KIND, "");
  const words = q.split(" ").filter(Boolean);
  const scored: { ward: T; score: number }[] = [];
  for (const ward of list) {
    const full = fold(ward.name);
    // phường đánh số ("Phường 1") thì bỏ tiền tố vẫn còn số để khớp
    const name = full.replace(KIND, "");
    const all = ` ${name} ${fold(ward.district ?? "")} ${fold(ward.province)} `;
    // khớp nguyên từ: "ba" không được dính vào "bạch", "1" không dính vào "10"
    if (!words.every((w) => all.includes(` ${w} `)) || !words.some((w) => ` ${name} `.includes(` ${w} `))) continue;
    scored.push({ ward, score: name === q ? 0 : ` ${q} `.includes(` ${name} `) ? 1 : name.includes(q) ? 2 : 3 });
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit).map((s) => s.ward);
}
