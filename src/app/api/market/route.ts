import { NextResponse } from "next/server";
import { cached, fetchSource } from "@/modules/lookup/cached";
import { parseFuel, parseGold } from "@/modules/lookup/market";

export const dynamic = "force-dynamic";

const todayVN = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

/** Giá vàng (đệm 10 phút) và xăng dầu (đệm 1 giờ). Nguồn nào lỗi thì phần đó là null. */
export async function GET() {
  const [gold, fuel] = await Promise.all([
    cached("market:gold", 10 * 60_000, async () => parseGold(await (await fetchSource("https://www.vang.today/api/prices")).json())),
    cached("market:fuel", 60 * 60_000, async () => parseFuel(await (await fetchSource(`https://giaxanghomnay.com/api/pvdate/${todayVN()}`)).json())),
  ]);
  return NextResponse.json({ gold, fuel }, { headers: { "Cache-Control": "public, max-age=300" } });
}
