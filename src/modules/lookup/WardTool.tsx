"use client";

import { useState } from "react";
import { Input, Label } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { card, Note, Tabs } from "@/modules/calculators/ui";
import type { NewWard, OldWard } from "./wards";

type Ward = OldWard | NewWard;
const place = (w: Ward) => [w.name, "district" in w ? w.district : "", w.province].filter(Boolean).join(", ");

export function WardTool() {
  const [side, setSide] = useState<"old" | "new">("old");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Ward[] | null>(null);
  const [picked, setPicked] = useState<{ ward: Ward; results: Ward[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = async (params: string): Promise<Ward[] | null> => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/wards?${params}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      return body.results;
    } catch {
      setError("Chưa lấy được dữ liệu. Thử lại sau ít phút.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    setPicked(null);
    setFound(await load(`side=${side}&q=${encodeURIComponent(query)}`));
  };
  const pick = async (ward: Ward) => {
    const results = await load(`${side === "old" ? "from" : "to"}=${ward.code}`);
    if (results) setPicked({ ward, results });
  };

  return (
    <div className="space-y-4">
      <Tabs value={side} onChange={(v) => { setSide(v); setFound(null); setPicked(null); }} items={[{ id: "old", label: "Địa chỉ cũ → mới" }, { id: "new", label: "Xã mới gồm những đâu" }]} />
      <form onSubmit={search} className={`${card} flex flex-wrap items-end gap-3`}>
        <div className="min-w-56 flex-1">
          <Label htmlFor="q">{side === "old" ? "Tên xã, phường cũ (thêm huyện, tỉnh để lọc)" : "Tên xã, phường mới (thêm tỉnh để lọc)"}</Label>
          <Input id="q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={side === "old" ? "phúc xá ba đình" : "hồng hà hà nội"} autoComplete="off" />
        </div>
        <Button type="submit" disabled={busy || query.trim().length < 2}>{busy ? "Đang tìm…" : "Tìm"}</Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {picked && (
        <section role="status" className={`${card} border-emerald-500 ring-1 ring-emerald-500`}>
          <p className="text-sm text-muted-foreground">{place(picked.ward)} {side === "old" ? "nay thuộc" : "gồm (toàn bộ hoặc một phần)"}</p>
          {picked.results.length === 0 && <p>Nguồn dữ liệu không có thông tin cho nơi này.</p>}
          <ul>{picked.results.map((w) => <li key={w.code} className="text-lg font-semibold">{place(w)}</li>)}</ul>
          {side === "old" && picked.results.length > 1 && <p className="mt-1 text-sm">Xã cũ này bị chia cho nhiều nơi; hãy hỏi UBND phường, xã để biết địa chỉ nhà bạn thuộc đâu.</p>}
        </section>
      )}
      {found && (
        <section className={card}>
          <p className="mb-2 text-sm text-muted-foreground">{found.length ? "Chọn đúng nơi bạn cần:" : "Không tìm thấy. Kiểm tra lại tên hoặc bỏ bớt từ."}</p>
          <ul className="space-y-1">
            {found.map((w) => (
              <li key={w.code}>
                <button type="button" onClick={() => pick(w)} className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted">{place(w)}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Note>Dữ liệu từ provinces.open-api.vn theo đợt sắp xếp đơn vị hành chính năm 2025 (34 tỉnh, thành). Lần tìm đầu có thể mất vài giây.</Note>
    </div>
  );
}
