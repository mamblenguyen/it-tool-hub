"use client";

import { useMemo, useState } from "react";
import { Copy, Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import { useLocalState } from "../local-state";
import { EMOJI_CATEGORIES, searchEmoji, type EmojiItem } from "./emoji-data";
import { card } from "./ui";

const INITIAL = { recent: [] as string[] };
const ALL = EMOJI_CATEGORIES.flatMap((c) => c.items);
const BY_CHAR = new Map(ALL.map((e) => [e.char, e]));

export function EmojiPicker() {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState(EMOJI_CATEGORIES[0].id);
  const [text, setText] = useState("");
  const [recent, setRecent] = useLocalState("emoji-picker", INITIAL);
  const [status, setStatus] = useState("");

  const found = useMemo(() => (query.trim() ? searchEmoji(query) : null), [query]);
  const shown: EmojiItem[] = found ?? EMOJI_CATEGORIES.find((c) => c.id === cat)!.items;
  const recentItems = recent.recent.map((c) => BY_CHAR.get(c)).filter((e): e is EmojiItem => !!e);

  const copy = async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus(message);
    } catch {
      setStatus("Trình duyệt không cho sao chép, hãy bôi đen và nhấn Ctrl+C");
    }
    setTimeout(() => setStatus(""), 2000);
  };

  const pick = (e: EmojiItem) => {
    setText((t) => t + e.char);
    setRecent({ recent: [e.char, ...recent.recent.filter((c) => c !== e.char)].slice(0, 24) });
    void copy(e.char, `Đã chép ${e.char}`);
  };

  const grid = (items: EmojiItem[]) => (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1">
      {items.map((e) => (
        <li key={e.char}>
          <button type="button" onClick={() => pick(e)} title={e.name} aria-label={e.name} className="grid h-11 w-full place-items-center rounded-lg text-2xl transition hover:scale-110 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
            {e.char}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-3`}>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="emoji-text" className="mb-0">Ô soạn (bấm emoji để thêm vào, tự chép emoji vừa bấm)</Label>
          <span role="status" aria-live="polite" className="text-xs text-emerald-600 dark:text-emerald-400">{status}</span>
        </div>
        <Textarea id="emoji-text" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Các emoji bạn chọn sẽ hiện ở đây" className="text-xl" />
        <div className="flex gap-2">
          <Button type="button" size="sm" disabled={!text} onClick={() => void copy(text, "Đã chép cả dòng")}><Copy className="size-4" /> Chép tất cả</Button>
          <Button type="button" size="sm" variant="outline" disabled={!text} onClick={() => setText("")}><Eraser className="size-4" /> Xóa</Button>
        </div>
      </section>

      <section className={`${card} space-y-3`}>
        <Input aria-label="Tìm emoji" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm emoji: tim, cười, lì xì, cà phê, xe máy…" />
        {!found && (
          <div role="tablist" aria-label="Nhóm emoji" className="flex flex-wrap gap-1">
            {EMOJI_CATEGORIES.map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)} className={`rounded-md px-3 py-1.5 text-sm transition ${cat === c.id ? "bg-primary text-primary-foreground" : "bg-muted/50 text-muted-foreground hover:text-foreground"}`}>{c.label}</button>
            ))}
          </div>
        )}
        {!found && recentItems.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Dùng gần đây</p>
            {grid(recentItems)}
          </div>
        )}
        <div>
          {found && <p className="mb-1 text-xs text-muted-foreground">{found.length} kết quả cho “{query.trim()}”</p>}
          {shown.length > 0 ? grid(shown) : <p className="py-6 text-center text-sm text-muted-foreground">Không có emoji phù hợp. Thử từ khác, ví dụ “vui”, “yêu”, “ăn”.</p>}
        </div>
      </section>
    </div>
  );
}
