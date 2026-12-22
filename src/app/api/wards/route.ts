import { NextResponse, type NextRequest } from "next/server";
import { cached, fetchSource } from "@/modules/lookup/cached";
import { flattenNew, flattenOld, searchWards, type NewWard, type OldWard } from "@/modules/lookup/wards";

export const dynamic = "force-dynamic";

const SOURCE = "https://provinces.open-api.vn/api";
const DAY = 86_400_000;

const oldList = () => cached<OldWard[]>("wards:old", DAY, async () => flattenOld(await (await fetchSource(`${SOURCE}/v1/?depth=3`)).json()));
const newList = () => cached<NewWard[]>("wards:new", DAY, async () => flattenNew(await (await fetchSource(`${SOURCE}/v2/?depth=2`)).json()));
const fail = () => NextResponse.json({ error: "Chưa lấy được dữ liệu địa giới từ nguồn" }, { status: 502 });

/**
 * `?side=old&q=` tìm xã cũ, `?side=new&q=` tìm xã mới;
 * `?from=<mã xã cũ>` → xã mới; `?to=<mã xã mới>` → các xã cũ gộp thành.
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const from = p.get("from");
  const to = p.get("to");
  if (from !== null || to !== null) {
    const code = Number(from ?? to);
    if (!Number.isInteger(code) || code <= 0 || code > 99_999) return NextResponse.json({ error: "Mã không hợp lệ" }, { status: 400 });
    const [olds, news] = await Promise.all([oldList(), newList()]);
    if (!olds || !news) return fail();
    if (from !== null) {
      const rows = await cached<{ ward: { code: number } }[]>(`wards:from:${code}`, DAY, async () => (await fetchSource(`${SOURCE}/v2/w/from-legacy/?legacy_code=${code}`)).json());
      if (!rows) return fail();
      return NextResponse.json({ results: rows.flatMap((r) => news.find((w) => w.code === r.ward.code) ?? []) });
    }
    const rows = await cached<{ code: number }[]>(`wards:to:${code}`, DAY, async () => (await fetchSource(`${SOURCE}/v2/w/${code}/to-legacies/`)).json());
    if (!rows) return fail();
    return NextResponse.json({ results: rows.flatMap((r) => olds.find((w) => w.code === r.code) ?? []) });
  }
  const query = (p.get("q") ?? "").slice(0, 80);
  const list = p.get("side") === "new" ? await newList() : await oldList();
  if (!list) return fail();
  return NextResponse.json({ results: searchWards<OldWard | NewWard>(list, query) });
}
