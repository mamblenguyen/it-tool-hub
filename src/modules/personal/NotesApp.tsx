"use client";

import { useState } from "react";
import { Pin, PinOff } from "lucide-react";
import { createSyncedStore } from "@/core/synced-store";
import { Input, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { card } from "@/modules/calculators/ui";
import { fold, newId, sortNotes, type Note } from "./logic";
import { useDoc } from "./use-doc";

const store = createSyncedStore({ tool: "ghi-chu", key: "notes", storageKey: "hub-ghi-chu" });
const valid = (n: Note) => typeof n.body === "string" && typeof n.title === "string";

export function NotesApp({ userId, saved }: { userId: string; saved: string | null }) {
  const { list, write, problem } = useDoc<Note>(store, "notes", valid, userId, saved);
  const [openId, setOpenId] = useState("");
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const open = list.find((n) => n.id === openId);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    if (write([...list, { id: newId(), title: "", body, pinned: false, at: new Date().toISOString() }])) setDraft("");
  };
  const patch = (note: Note, change: Partial<Note>) => write(list.map((n) => (n.id === note.id ? { ...n, ...change, at: new Date().toISOString() } : n)));
  const remove = (note: Note) => {
    if (!confirm("Xóa ghi chú này?")) return;
    write(list.filter((n) => n.id !== note.id));
    setOpenId("");
  };
  const q = fold(query.trim());
  const shown = sortNotes(list).filter((n) => !q || fold(`${n.title} ${n.body}`).includes(q));

  if (open) {
    return (
      <div className="space-y-3">
        {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" onClick={() => setOpenId("")}>← Các ghi chú</Button>
          <Button type="button" variant="outline" onClick={() => patch(open, { pinned: !open.pinned })}>{open.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />} {open.pinned ? "Bỏ ghim" : "Ghim"}</Button>
          <Button type="button" variant="outline" onClick={() => void navigator.clipboard.writeText(open.body)}>Chép</Button>
          <Button type="button" variant="ghost" onClick={() => remove(open)}>Xóa</Button>
        </div>
        <Input aria-label="Tiêu đề" placeholder="Tiêu đề (không bắt buộc)" maxLength={120} value={open.title} onChange={(e) => patch(open, { title: e.target.value })} />
        <Textarea aria-label="Nội dung" rows={16} maxLength={20000} value={open.body} onChange={(e) => patch(open, { body: e.target.value })} />
        <p className="text-xs text-muted-foreground">Tự lưu khi bạn gõ.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <form onSubmit={add} className={`${card} space-y-2`}>
        <Textarea aria-label="Ghi chú mới" rows={3} maxLength={20000} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ghi nhanh điều cần nhớ…" />
        <Button type="submit" disabled={!draft.trim()}>Lưu ghi chú</Button>
      </form>
      {list.length > 4 && <Input aria-label="Tìm ghi chú" placeholder="Tìm trong ghi chú…" value={query} onChange={(e) => setQuery(e.target.value)} />}
      {list.length === 0 && <p className="text-sm text-muted-foreground">Chưa có ghi chú nào. Ghi ở đây, mở trên điện thoại hay máy tính đều thấy.</p>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => setOpenId(n.id)} className={`${card} block h-full w-full text-left hover:bg-muted`}>
              <span className="flex items-start gap-2 font-semibold">
                <span className="min-w-0 flex-1 truncate">{n.title || n.body.split("\n")[0] || "Ghi chú trống"}</span>
                {n.pinned && <Pin aria-label="Đã ghim" className="size-4 shrink-0 text-primary" />}
              </span>
              <span className="mt-1 line-clamp-4 whitespace-pre-line break-words text-sm text-muted-foreground">{n.body}</span>
              <span className="mt-2 block text-xs text-muted-foreground">{new Date(n.at).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
