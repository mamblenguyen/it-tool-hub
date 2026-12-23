"use client";

import { useState } from "react";
import { Phone } from "lucide-react";
import { createSyncedStore } from "@/core/synced-store";
import { Input, Label, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { card } from "@/modules/calculators/ui";
import { UTILITIES } from "@/modules/lookup/power";
import { CONTACT_GROUPS, fold, newId, telHref, type Contact } from "./logic";
import { useDoc } from "./use-doc";

const store = createSyncedStore({ tool: "so-dia-chi", key: "book", storageKey: "hub-so-dia-chi" });
const valid = (c: Contact) => typeof c.name === "string" && typeof c.phone === "string";
const EMERGENCY = [
  { name: "Công an", phone: "113" },
  { name: "Cứu hỏa, cứu nạn", phone: "114" },
  { name: "Cấp cứu y tế", phone: "115" },
  { name: "Bảo vệ trẻ em", phone: "111" },
  { name: "Tìm kiếm cứu nạn", phone: "112" },
  ...Object.values(UTILITIES).flatMap((u) => (u.hotline ? [{ name: u.name, phone: u.hotline }] : [])),
];
const EMPTY = { name: "", phone: "", group: CONTACT_GROUPS[0] as string, note: "" };

export function ContactsApp({ userId, saved }: { userId: string; saved: string | null }) {
  const { list, write, problem } = useDoc<Contact>(store, "items", valid, userId, saved);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState("");
  const [query, setQuery] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const entry = { id: editing || newId(), name: form.name.trim(), phone: form.phone.trim(), group: form.group, note: form.note.trim() };
    if (!entry.name || !entry.phone) return;
    if (write(editing ? list.map((c) => (c.id === editing ? entry : c)) : [...list, entry])) {
      setForm({ ...EMPTY, group: form.group });
      setEditing("");
    }
  };
  const q = fold(query.trim());
  const shown = list.filter((c) => !q || fold(`${c.name} ${c.phone} ${c.group} ${c.note}`).includes(q));
  const groups = [...new Set(shown.map((c) => c.group))].sort((a, b) => a.localeCompare(b, "vi"));

  return (
    <div className="space-y-4">
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <section className={card}>
        <h2 className="font-semibold">Số khẩn cấp và tổng đài điện</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {EMERGENCY.map((e) => (
            <li key={e.phone}>
              <a href={telHref(e.phone)} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm hover:bg-muted">
                <span>{e.name}</span><b className="shrink-0 text-primary">{e.phone}</b>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={submit} className={`${card} grid gap-3 md:grid-cols-2`}>
        <div><Label htmlFor="name">Tên</Label><Input id="name" required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Chú Tư sửa ống nước" /></div>
        <div><Label htmlFor="phone">Số điện thoại</Label><Input id="phone" required type="tel" maxLength={30} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <div><Label htmlFor="group">Nhóm</Label><Select id="group" value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })}>{CONTACT_GROUPS.map((g) => <option key={g}>{g}</option>)}</Select></div>
        <div><Label htmlFor="note">Ghi chú (địa chỉ, mã khách hàng…)</Label><Input id="note" maxLength={200} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
        <div className="flex gap-2 md:col-span-2">
          <Button type="submit">{editing ? "Lưu sửa" : "Thêm vào sổ"}</Button>
          {editing && <Button type="button" variant="ghost" onClick={() => { setEditing(""); setForm(EMPTY); }}>Hủy</Button>}
        </div>
      </form>

      {list.length > 5 && <Input aria-label="Tìm trong sổ" placeholder="Tìm theo tên, số, nhóm…" value={query} onChange={(e) => setQuery(e.target.value)} />}
      {list.length === 0 && <p className="text-sm text-muted-foreground">Sổ còn trống. Thêm công an phường, công ty nước, thợ quen, mã khách hàng điện…</p>}
      {groups.map((group) => (
        <section key={group} className={card}>
          <h2 className="font-semibold">{group}</h2>
          <ul className="mt-2 divide-y">
            {shown.filter((c) => c.group === group).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <div className="min-w-0 flex-1 break-words">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-muted-foreground">{c.phone}{c.note && ` · ${c.note}`}</p>
                </div>
                <Button asChild size="sm" variant="outline"><a href={telHref(c.phone)}><Phone className="size-4" /> Gọi</a></Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(c.id); setForm(c); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Sửa</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => { if (confirm(`Xóa "${c.name}"?`)) write(list.filter((x) => x.id !== c.id)); }}>Xóa</Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
