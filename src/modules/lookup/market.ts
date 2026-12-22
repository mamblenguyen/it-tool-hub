/** Đọc dữ liệu giá vàng (vang.today) và giá xăng dầu (giaxanghomnay.com, lấy từ Petrolimex). Thuần. */

export type Gold = { name: string; buy: number; sell: number; change: number };
export type Fuel = { name: string; zone1: number; zone2: number; change: number };

const GOLD_NAMES: Record<string, string> = {
  SJL1L10: "Vàng miếng SJC",
  SJ9999: "Nhẫn SJC 9999",
  DOHNL: "DOJI Hà Nội",
  DOHCML: "DOJI TP.HCM",
  DOJINHTV: "DOJI nữ trang",
  PQHNVM: "PNJ Hà Nội",
  PQHN24NTT: "PNJ nữ trang 24K",
  BTSJC: "Bảo Tín Minh Châu SJC",
  BT9999NTT: "Bảo Tín nhẫn 9999",
  VIETTINMSJC: "VietinBank SJC",
  VNGSJC: "VN Gold SJC",
};

const price = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

export function parseGold(raw: unknown): { world: number | null; items: Gold[] } | null {
  const prices = (raw as { prices?: Record<string, Record<string, unknown>> })?.prices;
  if (!prices || typeof prices !== "object") return null;
  const items = Object.entries(GOLD_NAMES).flatMap(([code, name]) => {
    const p = prices[code];
    const buy = price(p?.buy);
    const sell = price(p?.sell);
    return buy && sell ? [{ name, buy, sell, change: Number(p.change_sell) || 0 }] : [];
  });
  return items.length ? { world: price(prices.XAUUSD?.buy), items } : null;
}

export function parseFuel(raw: unknown): { date: string; items: Fuel[] } | null {
  const rows = Array.isArray(raw) ? (raw.flat(2) as Record<string, unknown>[]) : [];
  const seen = new Set<string>();
  let date = "";
  const items = rows.flatMap((r) => {
    const name = typeof r?.title === "string" ? r.title : "";
    const zone1 = price(r?.zone1_price);
    const zone2 = price(r?.zone2_price);
    if (!name || !zone1 || !zone2 || seen.has(name)) return [];
    seen.add(name);
    date ||= String(r.date ?? "").slice(0, 10);
    return [{ name, zone1, zone2, change: Number(r.adjustment_change) || 0 }];
  });
  return items.length ? { date, items } : null;
}
