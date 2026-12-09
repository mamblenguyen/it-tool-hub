import { NextResponse } from "next/server";
import { cleanRates } from "@/modules/calculators/fx";

/** Tỷ giá theo USD cho công cụ quy đổi tiền tệ. Nguồn miễn phí cập nhật mỗi ngày nên chỉ hỏi lại sau 6 giờ. */
export const dynamic = "force-dynamic";

const SOURCE = "https://open.er-api.com/v6/latest/USD";
const TTL = 6 * 3600_000;

let cache: { at: number; body: { rates: Record<string, number>; updated: string | null; provider: string } } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < TTL) return json(cache.body);
  try {
    const res = await fetch(SOURCE, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    const raw = (await res.json()) as { result?: string; rates?: unknown; time_last_update_unix?: number };
    const rates = raw.result === "success" ? cleanRates(raw.rates) : null;
    if (!rates) throw new Error("bad payload");
    const updated = typeof raw.time_last_update_unix === "number" ? new Date(raw.time_last_update_unix * 1000).toISOString() : null;
    cache = { at: Date.now(), body: { rates, updated, provider: "ExchangeRate-API" } };
    return json(cache.body);
  } catch {
    // nguồn tạm lỗi: dùng bản cũ (kể cả quá hạn) thay vì báo lỗi, vì tỷ giá thay đổi chậm
    if (cache) return json(cache.body);
    return NextResponse.json({ error: "Chưa lấy được tỷ giá từ nguồn" }, { status: 502 });
  }
}

const json = (body: object) => NextResponse.json(body, { headers: { "Cache-Control": "public, max-age=600, s-maxage=3600" } });
