"use client";

import { useState } from "react";
import { Input, Label } from "@/components/ui/form";
import { card, Note } from "@/modules/calculators/ui";
import { findProvinces, lookupPlate, type PlateResult } from "./plates";

function Answer({ result }: { result: PlateResult }) {
  if (result.kind === "military") return <p>Biển bắt đầu bằng hai chữ cái là <b>biển quân đội</b> (nền đỏ, chữ trắng), không theo mã tỉnh.</p>;
  if (result.kind === "unknown") return <p>Đầu số <b>{result.code}</b> không dùng cho tỉnh, thành nào.</p>;
  return (
    <>
      {result.kind === "central" ? (
        <p className="text-xl font-bold">80: Cục Cảnh sát giao thông cấp</p>
      ) : (
        <>
          <p className="text-xl font-bold">{result.code}: {result.province}</p>
          {result.former !== result.province && <p className="text-sm text-muted-foreground">Trước sáp nhập là mã của {result.former}.</p>}
        </>
      )}
      {result.series && <p className="mt-2 text-sm">{result.series}</p>}
    </>
  );
}

export function PlateTool() {
  const [query, setQuery] = useState("");
  const hasDigit = /\d/.test(query);
  const result = hasDigit ? lookupPlate(query) : null;
  const list = findProvinces(hasDigit ? "" : query);

  return (
    <div className="space-y-4">
      <div className={card}>
        <Label htmlFor="plate">Biển số, đầu số hoặc tên tỉnh</Label>
        <Input id="plate" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="51F-123.45, 29, Bình Dương..." autoComplete="off" />
        <div aria-live="polite" className="mt-3">
          {result && <Answer result={result} />}
          {hasDigit && !result && <p className="text-sm text-muted-foreground">Nhập đủ hai chữ số đầu của biển.</p>}
        </div>
      </div>

      <ul className="grid gap-2 sm:grid-cols-2">
        {list.map((p) => (
          <li key={p.name} className="rounded-lg border bg-card p-3">
            <p className="font-semibold">{p.name}</p>
            <p className="text-sm">{p.codes.join(", ")}</p>
            {p.parts.length > 1 && <p className="mt-1 text-xs text-muted-foreground">{p.parts.map((x) => `${x.name} ${x.codes.join(", ")}`).join(" · ")}</p>}
          </li>
        ))}
      </ul>
      {list.length === 0 && <p className="text-sm text-muted-foreground">Không tìm thấy tỉnh nào tên như vậy.</p>}

      <div className={`${card} space-y-1 text-sm`}>
        <h2 className="font-semibold">Màu biển cho biết gì</h2>
        <p><b>Trắng, chữ đen:</b> cá nhân, doanh nghiệp, tổ chức.</p>
        <p><b>Vàng, chữ đen:</b> xe kinh doanh vận tải.</p>
        <p><b>Xanh, chữ trắng:</b> cơ quan Đảng, Nhà nước.</p>
        <p><b>Đỏ, chữ trắng:</b> xe quân đội.</p>
      </div>
      <Note>Mã theo Thông tư 51/2025/TT-BCA. Mã cho biết nơi đăng ký xe, không cho biết chủ xe là ai hay đang ở đâu. Biển cấp trước sáp nhập vẫn dùng bình thường.</Note>
    </div>
  );
}
