"use client";

import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form";
import { useLocalState } from "../local-state";
import { balances, settle, type Bill } from "./settle";

const INITIAL: { people: string[]; bills: Bill[] } = { people: [], bills: [] };
const vnd = (n: number) => `${n.toLocaleString("vi-VN")} ₫`;

export function SplitBill({ userId }: { userId: string }) {
  const [state, setState] = useLocalState(`split-bill:${userId}`, INITIAL);
  const [name, setName] = useState("");
  const [draft, setDraft] = useState({ label: "", amount: "", payer: "" });
  const [skip, setSkip] = useState<string[]>([]);
  const { people, bills } = state;

  const addPerson = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n || people.includes(n) || people.length >= 30) return;
    setState({ people: [...people, n], bills });
    setName("");
  };
  const removePerson = (p: string) =>
    setState({ people: people.filter((x) => x !== p), bills: bills.filter((b) => b.payer !== p).map((b) => ({ ...b, among: b.among.filter((x) => x !== p) })) });

  const addBill = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(draft.amount.replace(/\D/g, ""));
    const among = people.filter((p) => !skip.includes(p));
    const payer = draft.payer || people[0];
    if (!amount || !among.length || !payer) return;
    setState({ people, bills: [...bills, { id: crypto.randomUUID(), label: draft.label.trim() || "Khoản chi", amount, payer, among }] });
    setDraft({ label: "", amount: "", payer });
    setSkip([]);
  };

  const balance = balances(people, bills);
  const transfers = settle(balance);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">1. Những ai tham gia</h2>
        <form onSubmit={addPerson} className="mt-3 flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên" maxLength={30} className="max-w-xs" aria-label="Tên người" />
          <Button type="submit" variant="outline">Thêm</Button>
        </form>
        <ul className="mt-3 flex flex-wrap gap-2">
          {people.map((p) => (
            <li key={p} className="flex items-center gap-1 rounded-full border px-3 py-1 text-sm">
              {p}
              <button type="button" onClick={() => removePerson(p)} aria-label={`Bỏ ${p}`} className="text-muted-foreground hover:text-destructive"><X className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      </section>

      {people.length >= 2 && (
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">2. Ai đã trả khoản nào</h2>
          <form onSubmit={addBill} className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div><Label htmlFor="label">Khoản</Label><Input id="label" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder="Ăn tối" /></div>
              <div><Label htmlFor="amount">Số tiền (₫)</Label><Input id="amount" inputMode="numeric" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} required /></div>
              <div><Label htmlFor="payer">Người trả</Label><Select id="payer" value={draft.payer || people[0]} onChange={(e) => setDraft({ ...draft, payer: e.target.value })}>{people.map((p) => <option key={p}>{p}</option>)}</Select></div>
            </div>
            <fieldset className="flex flex-wrap gap-3 text-sm">
              <legend className="mb-1 text-muted-foreground">Chia cho</legend>
              {people.map((p) => (
                <label key={p} className="flex items-center gap-1.5">
                  <input type="checkbox" checked={!skip.includes(p)} onChange={(e) => setSkip(e.target.checked ? skip.filter((x) => x !== p) : [...skip, p])} /> {p}
                </label>
              ))}
            </fieldset>
            <Button type="submit">Thêm khoản</Button>
          </form>
          <ul className="mt-4 divide-y text-sm">
            {bills.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 py-2">
                <span>{b.label} · {b.payer} trả {vnd(b.amount)} · chia {b.among.length} người</span>
                <button type="button" aria-label="Xóa khoản" onClick={() => setState({ people, bills: bills.filter((x) => x.id !== b.id) })} className="text-muted-foreground hover:text-destructive"><Trash2 className="size-4" /></button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {bills.length > 0 && (
        <section className="rounded-xl border-2 border-primary/40 bg-card p-5 shadow-sm">
          <h2 className="font-semibold">3. Chuyển tiền cho nhau</h2>
          <ul className="mt-3 space-y-1">
            {transfers.map((t) => <li key={`${t.from}-${t.to}`}><b>{t.from}</b> chuyển <b>{t.to}</b>: {vnd(t.amount)}</li>)}
            {transfers.length === 0 && <li>Không ai nợ ai.</li>}
          </ul>
          <div className="mt-4 flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => navigator.clipboard?.writeText(transfers.map((t) => `${t.from} chuyển ${t.to}: ${vnd(t.amount)}`).join("\n"))}>Sao chép để gửi nhóm</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => window.confirm("Xóa hết để tính chuyến mới?") && setState(INITIAL)}>Làm mới</Button>
          </div>
        </section>
      )}
    </div>
  );
}
