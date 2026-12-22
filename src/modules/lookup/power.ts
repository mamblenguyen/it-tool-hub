/** Tỉnh nào do đơn vị điện lực nào phục vụ, và nơi tra lịch cắt điện chính thức. Số tổng đài lấy từ website của đơn vị. */

export type Utility = { id: "hanoi" | "npc" | "cpc" | "spc" | "hcm"; name: string; url: string; hotline?: string };

export const UTILITIES: Record<Utility["id"], Utility> = {
  hanoi: { id: "hanoi", name: "Điện lực Hà Nội (EVNHANOI)", url: "https://evnhanoi.vn" },
  npc: { id: "npc", name: "Điện lực miền Bắc (EVNNPC)", url: "https://cskh.npc.com.vn", hotline: "19006769" },
  cpc: { id: "cpc", name: "Điện lực miền Trung (EVNCPC)", url: "https://cskh.cpc.vn" },
  spc: { id: "spc", name: "Điện lực miền Nam (EVNSPC)", url: "https://cskh.evnspc.vn", hotline: "19001006" },
  hcm: { id: "hcm", name: "Điện lực TP.HCM (EVNHCMC)", url: "https://cskh.evnhcmc.vn", hotline: "1900545454" },
};

const list = (ids: Utility["id"], names: string) => names.split("|").map((province) => ({ province, ids: [ids] as Utility["id"][] }));

/** 34 tỉnh, thành. Tỉnh sáp nhập từ hai vùng điện lực thì có hai đơn vị. */
export const PROVINCES: { province: string; ids: Utility["id"][] }[] = [
  ...list("hanoi", "Hà Nội"),
  ...list("hcm", "TP. Hồ Chí Minh"),
  ...list("npc", "Bắc Ninh|Cao Bằng|Điện Biên|Hà Tĩnh|Hải Phòng|Hưng Yên|Lai Châu|Lạng Sơn|Lào Cai|Nghệ An|Ninh Bình|Phú Thọ|Quảng Ninh|Sơn La|Thái Nguyên|Thanh Hóa|Tuyên Quang"),
  ...list("cpc", "Đà Nẵng|Huế|Quảng Ngãi|Quảng Trị"),
  ...list("spc", "An Giang|Cà Mau|Cần Thơ|Đồng Nai|Đồng Tháp|Tây Ninh|Vĩnh Long"),
  { province: "Đắk Lắk", ids: ["cpc"] as Utility["id"][] },
  { province: "Gia Lai", ids: ["cpc"] as Utility["id"][] },
  { province: "Khánh Hòa", ids: ["cpc", "spc"] as Utility["id"][] },
  { province: "Lâm Đồng", ids: ["spc", "cpc"] as Utility["id"][] },
].sort((a, b) => a.province.localeCompare(b.province, "vi"));
