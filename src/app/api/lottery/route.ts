import { NextResponse, type NextRequest } from "next/server";
import { cached, fetchSource } from "@/modules/lookup/cached";
import { parseLotteryRss, REGIONS } from "@/modules/lookup/lottery";

export const dynamic = "force-dynamic";

/** Kết quả xổ số một miền, đệm 3 phút để giờ quay số vẫn cập nhật kịp. */
export async function GET(req: NextRequest) {
  const region = REGIONS.find((r) => r.id === req.nextUrl.searchParams.get("region"));
  if (!region) return NextResponse.json({ error: "Miền không hợp lệ" }, { status: 400 });
  const days = await cached(`lottery:${region.id}`, 3 * 60_000, async () => {
    const parsed = parseLotteryRss(await (await fetchSource(region.feed)).text());
    return parsed.length ? parsed : null;
  });
  if (!days) return NextResponse.json({ error: "Chưa lấy được kết quả từ nguồn" }, { status: 502 });
  return NextResponse.json({ days }, { headers: { "Cache-Control": "public, max-age=60" } });
}
