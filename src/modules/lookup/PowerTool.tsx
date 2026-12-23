"use client";

import { useState } from "react";
import Link from "@/components/link";
import { Label, Select } from "@/components/ui/form";
import { card, Note } from "@/modules/calculators/ui";
import { PROVINCES, UTILITIES } from "./power";

export function PowerTool() {
  const [province, setProvince] = useState("Hà Nội");
  const found = PROVINCES.find((p) => p.province === province)!;

  return (
    <div className="space-y-4">
      <section className={card}>
        <Label htmlFor="province">Bạn ở tỉnh, thành nào?</Label>
        <Select id="province" value={province} onChange={(e) => setProvince(e.target.value)}>{PROVINCES.map((p) => <option key={p.province}>{p.province}</option>)}</Select>
      </section>
      {found.ids.length > 1 && <p className="text-sm">{province} gồm địa bàn của hai tổng công ty. Chọn đơn vị đang ghi trên hóa đơn tiền điện của bạn.</p>}
      {found.ids.map((id) => {
        const u = UTILITIES[id];
        return (
          <section key={id} className={`${card} space-y-2`}>
            <h2 className="font-semibold">{u.name}</h2>
            <p className="flex flex-wrap gap-3 text-sm">
              <a href={u.url} target="_blank" rel="noreferrer" className="font-medium text-primary underline">Mở trang tra lịch tạm ngừng cấp điện</a>
              {u.hotline && <a href={`tel:${u.hotline}`} className="font-medium text-primary underline">Gọi tổng đài {u.hotline}</a>}
            </p>
          </section>
        );
      })}
      <p className="rounded-xl border bg-card p-4 text-sm">
        Đã biết lịch cắt điện? <Link href="/reminders" className="font-medium text-primary underline">Đặt lời nhắc</Link> để được báo trước trên điện thoại.
      </p>
      <Note>Các đơn vị điện lực không công bố dữ liệu cho bên thứ ba, nên Hub không tự lấy lịch được. Chuẩn bị mã khách hàng (in trên hóa đơn điện) để tra chính xác khu nhà bạn.</Note>
    </div>
  );
}
