const WEEKDAY = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];

/** "Thứ hai, 07/12/2026" từ một ngày 00:00 UTC. */
export const formatDay = (d: Date) =>
  `${WEEKDAY[d.getUTCDay()]}, ${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;

const CHI = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];
const CAN = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];
const HOURS = ["23–1h", "1–3h", "3–5h", "5–7h", "7–9h", "9–11h", "11–13h", "13–15h", "15–17h", "17–19h", "19–21h", "21–23h"];
/** Giờ hoàng đạo theo chi của ngày (các cặp ngày đối xung dùng chung): chỉ số giờ trong CHI. */
const GOOD = [
  [0, 1, 3, 6, 8, 9], // Tý, Ngọ
  [2, 3, 5, 8, 10, 11], // Sửu, Mùi
  [0, 1, 4, 5, 7, 10], // Dần, Thân
  [0, 2, 3, 6, 7, 9], // Mão, Dậu
  [2, 4, 5, 8, 9, 11], // Thìn, Tuất
  [1, 4, 6, 7, 10, 11], // Tỵ, Hợi
];

const julian = (d: Date) => Math.floor(d.getTime() / 86_400_000) + 2440588;

export const canChiDay = (d: Date) => `${CAN[(julian(d) + 9) % 10]} ${CHI[(julian(d) + 1) % 12]}`;

export const goodHours = (d: Date) => GOOD[((julian(d) + 1) % 12) % 6].map((i) => `${CHI[i]} (${HOURS[i]})`);
