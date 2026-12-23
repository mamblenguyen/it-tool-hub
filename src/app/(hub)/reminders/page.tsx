import type { Metadata } from "next";
import { db } from "@/core/db";
import { requireToolPage } from "@/core/auth/session";
import { addReminder, deleteReminder } from "@/modules/reminders/actions";
import { vapidKeys } from "@/modules/reminders/push";
import { PushToggle } from "@/modules/reminders/PushToggle";
import { vnToday } from "@/modules/reminders/schedule";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Badge, Input, Label, Select } from "@/components/ui/form";
import { formatDay } from "@/modules/today/format";

export const metadata: Metadata = { title: "Nhắc việc", robots: { index: false } };
export const dynamic = "force-dynamic";

const REPEAT = { NONE: "Một lần", MONTHLY: "Hằng tháng", YEARLY: "Hằng năm" } as const;
const IDEAS = ["Giỗ", "Sinh nhật", "Tiền điện", "Tiền nhà", "Bảo hiểm đáo hạn", "Đăng kiểm xe", "Mùng 1 / Rằm"];

export default async function RemindersPage() {
  const { user } = await requireToolPage("reminders", "/reminders");
  const [items, keys] = await Promise.all([
    db.reminder.findMany({ where: { userId: user.id }, orderBy: [{ eventDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }] }),
    vapidKeys(),
  ]);
  const today = vnToday();
  const upcoming = items.filter((r) => r.eventDate && r.eventDate >= today);
  const past = items.filter((r) => !upcoming.includes(r));

  const row = (r: (typeof items)[number]) => (
    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
      <span>
        <b>{r.title}</b>
        {r.note && <span className="text-muted-foreground"> · {r.note}</span>}
        <span className="block text-xs text-muted-foreground">
          {r.eventDate ? formatDay(r.eventDate) : ""} · {r.day}/{r.month} {r.calendar === "LUNAR" ? "âm lịch" : "dương lịch"} · {r.hour} giờ
          {r.daysBefore ? `, trước ${r.daysBefore} ngày` : ""}
        </span>
      </span>
      <span className="flex items-center gap-2">
        <Badge tone="blue">{REPEAT[r.repeat]}</Badge>
        <ConfirmButton label="Xóa" confirm={`Xóa lời nhắc “${r.title}”?`} action={deleteReminder.bind(null, r.id)} />
      </span>
    </li>
  );

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Nhắc việc</h1>
        <p className="mt-1 text-sm text-muted-foreground">Giỗ, sinh nhật theo âm lịch, hóa đơn, đáo hạn. Đến ngày, thông báo hiện trên thiết bị của bạn.{process.env.VERCEL ? " Bản này gửi một lượt vào khoảng 7 giờ sáng cho mọi lời nhắc trong ngày." : ""}</p>
      </div>
      <PushToggle publicKey={keys.publicKey} />

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">Thêm lời nhắc</h2>
        <ActionForm action={addReminder} submitLabel="Thêm" className="mt-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <Label htmlFor="title">Nhắc gì</Label>
              <Input id="title" name="title" required maxLength={120} list="reminder-ideas" />
              <datalist id="reminder-ideas">{IDEAS.map((i) => <option key={i} value={i} />)}</datalist>
            </div>
            <div><Label htmlFor="note">Ghi chú</Label><Input id="note" name="note" maxLength={500} /></div>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3 md:grid-cols-7">
            <div><Label htmlFor="calendar">Lịch</Label><Select id="calendar" name="calendar" defaultValue="SOLAR"><option value="SOLAR">Dương</option><option value="LUNAR">Âm</option></Select></div>
            <div><Label htmlFor="day">Ngày</Label><Input id="day" name="day" type="number" min={1} max={31} defaultValue={today.getUTCDate()} required /></div>
            <div><Label htmlFor="month">Tháng</Label><Input id="month" name="month" type="number" min={1} max={12} defaultValue={today.getUTCMonth() + 1} required /></div>
            <div><Label htmlFor="year">Năm</Label><Input id="year" name="year" type="number" min={2020} max={2100} defaultValue={today.getUTCFullYear()} required /></div>
            <div><Label htmlFor="repeat">Lặp</Label><Select id="repeat" name="repeat" defaultValue="YEARLY">{Object.entries(REPEAT).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></div>
            <div><Label htmlFor="daysBefore">Nhắc trước (ngày)</Label><Input id="daysBefore" name="daysBefore" type="number" min={0} max={60} defaultValue={0} required /></div>
            <div><Label htmlFor="hour">Lúc (giờ)</Label><Input id="hour" name="hour" type="number" min={0} max={23} defaultValue={8} required /></div>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Năm chỉ dùng cho lời nhắc một lần.</p>
        </ActionForm>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Sắp tới</h2>
        <ul className="divide-y rounded-xl border bg-card shadow-xs">
          {upcoming.map(row)}
          {upcoming.length === 0 && <li className="p-4 text-sm text-muted-foreground">Chưa có lời nhắc nào.</li>}
        </ul>
      </section>
      {past.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold text-muted-foreground">Đã qua</h2>
          <ul className="divide-y rounded-xl border bg-card opacity-70">{past.map(row)}</ul>
        </section>
      )}
    </main>
  );
}
