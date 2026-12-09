/** Đổi đơn vị: chiều dài, khối lượng, nhiệt độ, diện tích, thể tích, tốc độ. Thuần. */

export type Unit = { id: string; label: string; symbol: string; /** số đơn vị cơ sở trong 1 đơn vị này */ factor: number };
export type UnitGroup = { id: string; label: string; units: readonly Unit[]; /** nhiệt độ không đổi bằng nhân hệ số */ special?: "temperature" };

export const UNIT_GROUPS: readonly UnitGroup[] = [
  {
    id: "length",
    label: "Chiều dài",
    units: [
      { id: "mm", label: "Milimét", symbol: "mm", factor: 0.001 },
      { id: "cm", label: "Xentimét", symbol: "cm", factor: 0.01 },
      { id: "m", label: "Mét", symbol: "m", factor: 1 },
      { id: "km", label: "Kilômét", symbol: "km", factor: 1000 },
      { id: "in", label: "Inch", symbol: "in", factor: 0.0254 },
      { id: "ft", label: "Foot", symbol: "ft", factor: 0.3048 },
      { id: "yd", label: "Yard", symbol: "yd", factor: 0.9144 },
      { id: "mi", label: "Dặm Anh", symbol: "mi", factor: 1609.344 },
      { id: "nmi", label: "Hải lý", symbol: "nmi", factor: 1852 },
    ],
  },
  {
    id: "mass",
    label: "Khối lượng",
    units: [
      { id: "mg", label: "Miligam", symbol: "mg", factor: 0.000001 },
      { id: "g", label: "Gam", symbol: "g", factor: 0.001 },
      { id: "kg", label: "Kilôgam", symbol: "kg", factor: 1 },
      { id: "ta", label: "Tạ", symbol: "tạ", factor: 100 },
      { id: "t", label: "Tấn", symbol: "tấn", factor: 1000 },
      { id: "luong", label: "Lượng (cây vàng)", symbol: "lượng", factor: 0.0375 },
      { id: "oz", label: "Ounce", symbol: "oz", factor: 0.028349523125 },
      { id: "lb", label: "Pound", symbol: "lb", factor: 0.45359237 },
    ],
  },
  {
    id: "temperature",
    label: "Nhiệt độ",
    special: "temperature",
    units: [
      { id: "c", label: "Độ C", symbol: "°C", factor: 1 },
      { id: "f", label: "Độ F", symbol: "°F", factor: 1 },
      { id: "k", label: "Kelvin", symbol: "K", factor: 1 },
    ],
  },
  {
    id: "area",
    label: "Diện tích",
    units: [
      { id: "cm2", label: "Xentimét vuông", symbol: "cm²", factor: 0.0001 },
      { id: "m2", label: "Mét vuông", symbol: "m²", factor: 1 },
      { id: "ha", label: "Héc-ta", symbol: "ha", factor: 10_000 },
      { id: "km2", label: "Kilômét vuông", symbol: "km²", factor: 1_000_000 },
      { id: "sao", label: "Sào Bắc Bộ", symbol: "sào", factor: 360 },
      { id: "congnam", label: "Công đất Nam Bộ", symbol: "công", factor: 1000 },
      { id: "ft2", label: "Foot vuông", symbol: "ft²", factor: 0.09290304 },
      { id: "ac", label: "Mẫu Anh (acre)", symbol: "ac", factor: 4046.8564224 },
    ],
  },
  {
    id: "volume",
    label: "Thể tích",
    units: [
      { id: "ml", label: "Mililít", symbol: "ml", factor: 0.001 },
      { id: "l", label: "Lít", symbol: "l", factor: 1 },
      { id: "m3", label: "Mét khối", symbol: "m³", factor: 1000 },
      { id: "tsp", label: "Thìa cà phê (Mỹ)", symbol: "tsp", factor: 0.00492892159375 },
      { id: "tbsp", label: "Thìa canh (Mỹ)", symbol: "tbsp", factor: 0.01478676478125 },
      { id: "cup", label: "Cốc (Mỹ)", symbol: "cup", factor: 0.2365882365 },
      { id: "gal", label: "Gallon (Mỹ)", symbol: "gal", factor: 3.785411784 },
    ],
  },
  {
    id: "speed",
    label: "Tốc độ",
    units: [
      { id: "ms", label: "Mét/giây", symbol: "m/s", factor: 1 },
      { id: "kmh", label: "Kilômét/giờ", symbol: "km/h", factor: 1 / 3.6 },
      { id: "mph", label: "Dặm/giờ", symbol: "mph", factor: 0.44704 },
      { id: "kn", label: "Hải lý/giờ (knot)", symbol: "kn", factor: 1852 / 3600 },
    ],
  },
];

const toCelsius = (v: number, from: string) => (from === "f" ? ((v - 32) * 5) / 9 : from === "k" ? v - 273.15 : v);
const fromCelsius = (c: number, to: string) => (to === "f" ? (c * 9) / 5 + 32 : to === "k" ? c + 273.15 : c);

/** Đổi `value` từ đơn vị `from` sang `to` trong nhóm `groupId`. Null nếu nhóm hoặc đơn vị không tồn tại. */
export function convert(groupId: string, from: string, to: string, value: number): number | null {
  const group = UNIT_GROUPS.find((g) => g.id === groupId);
  const a = group?.units.find((u) => u.id === from);
  const b = group?.units.find((u) => u.id === to);
  if (!group || !a || !b || !Number.isFinite(value)) return null;
  if (group.special === "temperature") return fromCelsius(toCelsius(value, from), to);
  return (value * a.factor) / b.factor;
}

/** Số đẹp để hiển thị: bỏ số 0 thừa, dùng ký hiệu khoa học cho số rất lớn hoặc rất nhỏ. */
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e15 || abs < 1e-6) return n.toExponential(4).replace(/\.?0+e/, "e");
  const rounded = Number(n.toPrecision(10));
  return rounded.toLocaleString("vi-VN", { maximumFractionDigits: 8 });
}
