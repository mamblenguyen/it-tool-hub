/**
 * Mã biển số xe theo 34 tỉnh, thành (Phụ lục của Thông tư 51/2025/TT-BCA).
 * Tỉnh hợp nhất giữ toàn bộ mã của các tỉnh cũ, nên mỗi mã vẫn cho biết xe đăng ký ở địa bàn nào trước đây.
 */

/** [tỉnh, thành hiện nay, [[tên địa phương trước sáp nhập, các mã]]] */
const TABLE: [string, [string, number[]][]][] = [
  ["An Giang", [["An Giang", [67]], ["Kiên Giang", [68]]]],
  ["Bắc Ninh", [["Bắc Ninh", [99]], ["Bắc Giang", [98]]]],
  ["Cà Mau", [["Cà Mau", [69]], ["Bạc Liêu", [94]]]],
  ["Cần Thơ", [["Cần Thơ", [65]], ["Sóc Trăng", [83]], ["Hậu Giang", [95]]]],
  ["Cao Bằng", [["Cao Bằng", [11]]]],
  ["Đà Nẵng", [["Đà Nẵng", [43]], ["Quảng Nam", [92]]]],
  ["Đắk Lắk", [["Đắk Lắk", [47]], ["Phú Yên", [78]]]],
  ["Điện Biên", [["Điện Biên", [27]]]],
  ["Đồng Nai", [["Đồng Nai", [39, 60]], ["Bình Phước", [93]]]],
  ["Đồng Tháp", [["Đồng Tháp", [66]], ["Tiền Giang", [63]]]],
  ["Gia Lai", [["Gia Lai", [81]], ["Bình Định", [77]]]],
  ["Hà Nội", [["Hà Nội", [29, 30, 31, 32, 33, 40]]]],
  ["Hà Tĩnh", [["Hà Tĩnh", [38]]]],
  ["Hải Phòng", [["Hải Phòng", [15, 16]], ["Hải Dương", [34]]]],
  ["Hưng Yên", [["Hưng Yên", [89]], ["Thái Bình", [17]]]],
  ["Khánh Hòa", [["Khánh Hòa", [79]], ["Ninh Thuận", [85]]]],
  ["Lai Châu", [["Lai Châu", [25]]]],
  ["Lâm Đồng", [["Lâm Đồng", [49]], ["Đắk Nông", [48]], ["Bình Thuận", [86]]]],
  ["Lạng Sơn", [["Lạng Sơn", [12]]]],
  ["Lào Cai", [["Lào Cai", [24]], ["Yên Bái", [21]]]],
  ["Nghệ An", [["Nghệ An", [37]]]],
  ["Ninh Bình", [["Ninh Bình", [35]], ["Nam Định", [18]], ["Hà Nam", [90]]]],
  ["Phú Thọ", [["Phú Thọ", [19]], ["Hòa Bình", [28]], ["Vĩnh Phúc", [88]]]],
  ["Quảng Ngãi", [["Quảng Ngãi", [76]], ["Kon Tum", [82]]]],
  ["Quảng Ninh", [["Quảng Ninh", [14]]]],
  ["Quảng Trị", [["Quảng Trị", [74]], ["Quảng Bình", [73]]]],
  ["Sơn La", [["Sơn La", [26]]]],
  ["Tây Ninh", [["Tây Ninh", [70]], ["Long An", [62]]]],
  ["Thái Nguyên", [["Thái Nguyên", [20]], ["Bắc Kạn", [97]]]],
  ["Thanh Hóa", [["Thanh Hóa", [36]]]],
  ["TP. Hồ Chí Minh", [["TP. Hồ Chí Minh", [41, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59]], ["Bình Dương", [61]], ["Bà Rịa - Vũng Tàu", [72]]]],
  ["Huế", [["Huế", [75]]]],
  ["Tuyên Quang", [["Tuyên Quang", [22]], ["Hà Giang", [23]]]],
  ["Vĩnh Long", [["Vĩnh Long", [64]], ["Bến Tre", [71]], ["Trà Vinh", [84]]]],
];

export type Province = { name: string; codes: number[]; parts: { name: string; codes: number[] }[] };

export const PLATE_PROVINCES: Province[] = TABLE.map(([name, parts]) => ({
  name,
  codes: parts.flatMap(([, codes]) => codes).sort((a, b) => a - b),
  parts: parts.map(([part, codes]) => ({ name: part, codes })),
})).sort((a, b) => a.name.localeCompare(b.name, "vi"));

/** Ký hiệu sê-ri đặc biệt: cho biết loại chủ xe. */
const SERIES: Record<string, string> = {
  NG: "Cơ quan đại diện ngoại giao, lãnh sự và nhân viên mang chứng thư ngoại giao",
  QT: "Tổ chức quốc tế và nhân viên mang chứng thư ngoại giao",
  CV: "Nhân viên hành chính, kỹ thuật của cơ quan đại diện, tổ chức quốc tế",
  NN: "Tổ chức, văn phòng đại diện và cá nhân người nước ngoài",
  CD: "Xe chuyên dùng của lực lượng Công an",
  KT: "Xe của doanh nghiệp quân đội",
  RM: "Rơ moóc, sơ mi rơ moóc",
  MK: "Máy kéo",
  TĐ: "Xe lắp ráp trong nước được thí điểm",
  HC: "Xe hoạt động trong phạm vi hạn chế, xe bốn bánh có gắn động cơ",
};

export const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();

export type PlateResult =
  | { kind: "local"; code: number; province: string; former: string; series?: string }
  | { kind: "central"; series?: string }
  | { kind: "military" }
  | { kind: "unknown"; code: number };

/** Đọc một biển số hoặc đầu số, ví dụ "51F-123.45", "29", "80 NG 001-02". Không nhận ra thì null. */
export function lookupPlate(input: string): PlateResult | null {
  const text = input.toUpperCase().replace(/[\s.\-]/g, "");
  // biển quân đội bắt đầu bằng hai chữ cái (QA, TM, KA...) rồi đến số
  if (/^[A-Z]{2}\d{2,}$/.test(text)) return { kind: "military" };
  const match = /^(\d{2})(?!$)(.*)$|^(\d{2})$/.exec(text);
  if (!match) return null;
  const code = Number(match[1] ?? match[3]);
  const rest = match[2] ?? "";
  const letters = /^(NG|QT|CV|NN|CD|KT|RM|MK|TĐ|HC)/.exec(rest)?.[1];
  const series = letters ? `${letters}: ${SERIES[letters]}` : undefined;
  if (code === 80) return { kind: "central", series };
  for (const p of PLATE_PROVINCES) {
    const part = p.parts.find((x) => x.codes.includes(code));
    if (part) return { kind: "local", code, province: p.name, former: part.name, series };
  }
  return { kind: "unknown", code };
}

/** Tìm mã theo tên tỉnh mới hoặc cũ, gõ không dấu cũng được. */
export function findProvinces(query: string): Province[] {
  const q = fold(query);
  if (!q) return PLATE_PROVINCES;
  return PLATE_PROVINCES.filter((p) => [p.name, ...p.parts.map((x) => x.name)].some((n) => fold(n).includes(q)) || (["sai gon", "hcm", "tphcm"].includes(q) && p.name === "TP. Hồ Chí Minh"));
}
