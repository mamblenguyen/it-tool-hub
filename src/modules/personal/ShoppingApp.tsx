"use client";

import { useState } from "react";
import { createSyncedStore } from "@/core/synced-store";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { card, Tabs } from "@/modules/calculators/ui";
import { addItems, pickDish, type Dish, type Item } from "./logic";
import { useDoc } from "./use-doc";

const store = createSyncedStore({ tool: "di-cho", key: "list", storageKey: "hub-di-cho" });
const valid = (i: Item) => typeof i.name === "string";
const MEALS: { id: Dish["meal"]; label: string }[] = [{ id: "Sáng", label: "Bữa sáng" }, { id: "Trưa, tối", label: "Trưa, tối" }, { id: "Chay", label: "Món chay" }];

export function ShoppingApp({ userId, saved }: { userId: string; saved: string | null }) {
  const { list, write, problem } = useDoc<Item>(store, "items", valid, userId, saved);
  const [text, setText] = useState("");
  const [meal, setMeal] = useState<Dish["meal"]>("Trưa, tối");
  const [dish, setDish] = useState<Dish | null>(null);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (write(addItems(list, text.split(/[,\n;]/)))) setText("");
  };
  const toBuy = list.filter((i) => !i.done);
  const bought = list.filter((i) => i.done);
  const row = (i: Item) => (
    <li key={i.id} className="flex items-center gap-3 py-2">
      <label className="flex min-w-0 flex-1 items-center gap-3">
        <input type="checkbox" className="size-5 shrink-0" checked={i.done} onChange={() => write(list.map((x) => (x.id === i.id ? { ...x, done: !x.done } : x)))} />
        <span className={`break-words ${i.done ? "text-muted-foreground line-through" : ""}`}>{i.name}</span>
      </label>
      <Button type="button" variant="ghost" size="sm" aria-label={`Xóa ${i.name}`} onClick={() => write(list.filter((x) => x.id !== i.id))}>Xóa</Button>
    </li>
  );

  return (
    <div className="space-y-4">
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">Hôm nay ăn gì?</h2>
        <Tabs value={meal} onChange={(m) => { setMeal(m); setDish(null); }} items={MEALS} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={() => setDish(pickDish(meal, dish?.name ?? ""))}>{dish ? "Đổi món khác" : "Gợi ý một món"}</Button>
          {dish && <Button type="button" variant="outline" onClick={() => write(addItems(list, dish.buy))}>Thêm nguyên liệu vào danh sách</Button>}
        </div>
        {dish && (
          <div role="status">
            <p className="text-lg font-bold">{dish.name}</p>
            <p className="text-sm text-muted-foreground">Cần: {dish.buy.join(", ")}</p>
          </div>
        )}
      </section>

      <section className={card}>
        <h2 className="font-semibold">Danh sách đi chợ {toBuy.length > 0 && <span className="text-sm font-normal text-muted-foreground">· còn {toBuy.length} món</span>}</h2>
        <form onSubmit={add} className="mt-3 flex gap-2">
          <Input aria-label="Thêm món cần mua" value={text} maxLength={400} onChange={(e) => setText(e.target.value)} placeholder="trứng, sữa, rau muống" />
          <Button type="submit" disabled={!text.trim()}>Thêm</Button>
        </form>
        <ul className="mt-2 divide-y">{toBuy.map(row)}</ul>
        {list.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Chưa có gì. Gõ nhiều món cách nhau bằng dấu phẩy.</p>}
        {bought.length > 0 && (
          <>
            <div className="mt-4 flex items-center justify-between">
              <h3 className="text-sm font-medium text-muted-foreground">Đã mua ({bought.length})</h3>
              <Button type="button" variant="ghost" size="sm" onClick={() => write(toBuy)}>Dọn mục đã mua</Button>
            </div>
            <ul className="divide-y">{bought.map(row)}</ul>
          </>
        )}
      </section>
    </div>
  );
}
