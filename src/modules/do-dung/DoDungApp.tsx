"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { BellPlus, Trash2 } from "lucide-react";
import { Badge, Input, Label, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { createSyncedStore } from "@/core/synced-store";
import { addReminder } from "@/modules/reminders/actions";
import { parseDate, todayVN } from "@/modules/calculators/dates";
import { card, Tabs, vnd } from "@/modules/calculators/ui";
import { DEADLINE_KINDS, MAX_ITEMS, parseBook, status, warrantyEnd, type Book } from "./logic";

const store = createSyncedStore({ tool: "do-dung", key: "book", storageKey: "hub-do-dung" });
const viDay = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const whole = (fd: FormData, k: string) => {
  const d = text(fd, k).replace(/\D/g, "");
  return d ? Number(d) : null;
};
const newId = () => Math.random().toString(36).slice(2, 10);

function Remove({ onConfirm, name }: { onConfirm: () => void; name: string }) {
  const [asking, setAsking] = useState(false);
  return asking ? (
    <Button type="button" variant="destructive" size="sm" autoFocus onBlur={() => setAsking(false)} onClick={onConfirm}>Xóa?</Button>
  ) : (
    <Button type="button" variant="ghost" size="icon" aria-label={`Xóa ${name}`} onClick={() => setAsking(true)}><Trash2 className="size-4" /></Button>
  );
}

function F({ label, name, ...props }: { label: string; name: string } & React.ComponentProps<"input">) {
  return (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} autoComplete="off" maxLength={120} {...props} />
    </div>
  );
}

export function DoDungApp({ userId, saved, canRemind }: { userId: string; saved: string | null; canRemind: boolean }) {
  const [tab, setTab] = useState<"deadline" | "service" | "warranty">("deadline");
  const [message, setMessage] = useState("");
  const raw = useSyncExternalStore(store.subscribe, store.read, () => saved ?? "");
  const sync = useSyncExternalStore(store.subscribe, store.status, () => "idle" as const);
  useEffect(() => store.init(userId, saved), [userId, saved]);

  const book = parseBook(raw || saved || "");
  const today = todayVN();
  const update = (patch: Partial<Book>) => store.write(JSON.stringify({ ...book, ...patch, updatedAt: new Date().toISOString() }));
  const full = book.deadlines.length + book.services.length + book.warranties.length >= MAX_ITEMS;

  const submit = (make: (fd: FormData) => Partial<Book>) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (full) return setMessage(`Sổ đã đủ ${MAX_ITEMS} mục, hãy xóa bớt mục cũ.`);
    update(make(new FormData(e.currentTarget)));
    setMessage("");
    e.currentTarget.reset();
  };

  const remind = async (title: string, due: string) => {
    const d = parseDate(due);
    if (!d) return;
    const fd = new FormData();
    const fields = { title: title.slice(0, 120), note: "Tạo từ Xe & đồ dùng", calendar: "SOLAR", repeat: "NONE", day: d.getUTCDate(), month: d.getUTCMonth() + 1, year: d.getUTCFullYear(), daysBefore: 7, hour: 8 };
    for (const [k, v] of Object.entries(fields)) fd.set(k, String(v));
    const r = await addReminder(fd);
    setMessage(r.ok ? `Đã thêm lời nhắc trước 7 ngày cho “${title}”. Bật thông báo ở trang Nhắc việc để nhận trên điện thoại.` : r.error.message);
  };
  const bell = (title: string, due: string) =>
    canRemind && status(due, today) && status(due, today)!.daysLeft >= 0 ? (
      <Button type="button" variant="ghost" size="icon" aria-label={`Nhắc tôi: ${title}`} title="Thêm vào Nhắc việc" onClick={() => remind(title, due)}><BellPlus className="size-4" /></Button>
    ) : null;
  const badge = (due: string) => {
    const s = status(due, today);
    return s ? <Badge tone={s.tone}>{s.text}</Badge> : null;
  };

  return (
    <div className="space-y-4">
      <Tabs value={tab} onChange={setTab} items={[{ id: "deadline", label: "Hạn giấy tờ xe" }, { id: "service", label: "Sổ bảo dưỡng" }, { id: "warranty", label: "Sổ bảo hành" }]} />
      {message && <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">{message}</p>}
      {sync === "offline" && <p role="alert" className="text-sm text-destructive">Chưa lưu được lên tài khoản; dữ liệu đang giữ trên máy này.</p>}

      {tab === "deadline" && (
        <>
          <form className={`${card} grid gap-3 sm:grid-cols-4 sm:items-end`} onSubmit={submit((fd) => ({ deadlines: [...book.deadlines, { id: newId(), vehicle: text(fd, "vehicle"), kind: text(fd, "kind"), due: text(fd, "due") }] }))}>
            <F label="Xe / biển số" name="vehicle" required />
            <div>
              <Label htmlFor="kind">Loại</Label>
              <Select id="kind" name="kind">{DEADLINE_KINDS.map((k) => <option key={k}>{k}</option>)}</Select>
            </div>
            <F label="Ngày hết hạn" name="due" type="date" required />
            <Button type="submit">Thêm</Button>
          </form>
          <List empty="Chưa có hạn nào. Thêm đăng kiểm, bảo hiểm, bằng lái để khỏi quên.">
            {[...book.deadlines].sort((a, b) => a.due.localeCompare(b.due)).map((d) => (
              <Row key={d.id} title={`${d.kind} · ${d.vehicle}`} sub={`Hết hạn ${viDay(d.due)}`}>
                {badge(d.due)}
                {bell(`${d.kind} ${d.vehicle}`, d.due)}
                <Remove name={d.kind} onConfirm={() => update({ deadlines: book.deadlines.filter((x) => x.id !== d.id) })} />
              </Row>
            ))}
          </List>
        </>
      )}

      {tab === "service" && (
        <>
          <form
            className={`${card} grid gap-3 sm:grid-cols-4 sm:items-end`}
            onSubmit={submit((fd) => ({
              services: [...book.services, { id: newId(), vehicle: text(fd, "vehicle"), date: text(fd, "date"), km: whole(fd, "km"), work: text(fd, "work"), cost: whole(fd, "cost") ?? 0, nextDate: text(fd, "nextDate"), nextKm: whole(fd, "nextKm") }],
            }))}
          >
            <F label="Xe / biển số" name="vehicle" required />
            <F label="Ngày làm" name="date" type="date" required />
            <F label="Số km lúc làm" name="km" inputMode="numeric" />
            <F label="Chi phí (₫)" name="cost" inputMode="numeric" />
            <div className="sm:col-span-2"><F label="Đã làm gì (thay nhớt, lốp, ắc quy…)" name="work" required /></div>
            <F label="Lần sau vào ngày" name="nextDate" type="date" />
            <F label="Hoặc khi đến km" name="nextKm" inputMode="numeric" />
            <Button type="submit" className="sm:col-start-4">Thêm</Button>
          </form>
          {book.services.length > 0 && <p className="text-sm">Tổng chi phí đã ghi: <strong>{vnd(book.services.reduce((s, x) => s + (x.cost || 0), 0))}</strong></p>}
          <List empty="Chưa ghi lần bảo dưỡng nào.">
            {[...book.services].sort((a, b) => b.date.localeCompare(a.date)).map((s) => (
              <Row
                key={s.id}
                title={`${s.work} · ${s.vehicle}`}
                sub={[viDay(s.date), s.km ? `${s.km.toLocaleString("vi-VN")} km` : "", s.cost ? vnd(s.cost) : "", s.nextDate ? `lần sau ${viDay(s.nextDate)}` : "", s.nextKm ? `hoặc ${s.nextKm.toLocaleString("vi-VN")} km` : ""].filter(Boolean).join(" · ")}
              >
                {s.nextDate && badge(s.nextDate)}
                {s.nextDate && bell(`Bảo dưỡng ${s.vehicle}: ${s.work}`, s.nextDate)}
                <Remove name={s.work} onConfirm={() => update({ services: book.services.filter((x) => x.id !== s.id) })} />
              </Row>
            ))}
          </List>
        </>
      )}

      {tab === "warranty" && (
        <>
          <form className={`${card} grid gap-3 sm:grid-cols-4 sm:items-end`} onSubmit={submit((fd) => ({ warranties: [...book.warranties, { id: newId(), item: text(fd, "item"), bought: text(fd, "bought"), months: whole(fd, "months") ?? 12, note: text(fd, "note") }] }))}>
            <F label="Món đồ" name="item" required />
            <F label="Ngày mua" name="bought" type="date" required />
            <F label="Bảo hành (tháng)" name="months" inputMode="numeric" defaultValue="12" required />
            <F label="Nơi mua, số máy…" name="note" />
            <Button type="submit" className="sm:col-start-4">Thêm</Button>
          </form>
          <List empty="Chưa có món nào. Ghi lại để biết còn bảo hành hay không.">
            {[...book.warranties].sort((a, b) => (warrantyEnd(a) ?? "").localeCompare(warrantyEnd(b) ?? "")).map((w) => {
              const end = warrantyEnd(w) ?? "";
              return (
                <Row key={w.id} title={w.item} sub={[`Mua ${viDay(w.bought)}`, end ? `bảo hành đến ${viDay(end)}` : "", w.note].filter(Boolean).join(" · ")}>
                  {badge(end)}
                  {bell(`Sắp hết bảo hành: ${w.item}`, end)}
                  <Remove name={w.item} onConfirm={() => update({ warranties: book.warranties.filter((x) => x.id !== w.id) })} />
                </Row>
              );
            })}
          </List>
        </>
      )}
    </div>
  );
}

function List({ empty, children }: { empty: string; children: React.ReactNode[] }) {
  return children.length ? <ul className="space-y-2">{children}</ul> : <p className="text-sm text-muted-foreground">{empty}</p>;
}

function Row({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <li className={`${card} flex flex-wrap items-center gap-3 !p-3`}>
      <div className="min-w-0 flex-1">
        <p className="break-words font-medium">{title}</p>
        <p className="break-words text-xs text-muted-foreground">{sub}</p>
      </div>
      <div className="flex items-center gap-1">{children}</div>
    </li>
  );
}
