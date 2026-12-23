"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { todayVN } from "./dates";
import { AUDIENCES, fillWish, OCCASIONS, tetName, WISHES, type Audience, type Occasion } from "./greetings";
import { card, Field, Note, Tabs } from "./ui";

export function WishPicker() {
  const [occasion, setOccasion] = useState<Occasion>("sinh-nhat");
  const [audience, setAudience] = useState<Audience>("ban");
  const [name, setName] = useState("");
  const [copied, setCopied] = useState("");
  const call = name.trim() || AUDIENCES.find((a) => a.id === audience)!.call;
  const year = tetName(todayVN());

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
    } catch {
      setCopied("");
      alert("Trình duyệt không cho chép tự động. Hãy bôi đen lời chúc rồi chép.");
    }
  };

  return (
    <div className="space-y-4">
      <Tabs value={occasion} onChange={setOccasion} items={[...OCCASIONS]} />
      <div>
        <Tabs value={audience} onChange={setAudience} items={AUDIENCES.map((a) => ({ id: a.id, label: a.label }))} />
      </div>
      <Field id="wish-name" label="Bạn gọi người nhận là gì? (không bắt buộc)" value={name} onChange={setName} inputMode="text" hint="Ví dụ: Lan, anh Minh, mẹ, sếp" />
      <ul className="space-y-3">
        {WISHES[occasion][audience].map((template) => {
          const text = fillWish(template, call, year);
          return (
            <li key={template} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
              <p className="min-w-0 flex-1 basis-60">{text}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => copy(text)}>
                {copied === text ? "Đã chép ✓" : "Chép"}
              </Button>
            </li>
          );
        })}
      </ul>
      <Note>Chép rồi sửa thêm một kỷ niệm riêng, lời chúc sẽ thật hơn nhiều.</Note>
    </div>
  );
}
