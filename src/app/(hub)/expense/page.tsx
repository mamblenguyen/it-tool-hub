import type { Metadata } from "next";
import Link from "@/components/link";
import { db } from "@/core/db";
import { requireToolPage } from "@/core/auth/session";
import { formatVnd } from "@/core/billing-model";
import { addExpense, deleteExpense } from "@/modules/expense/actions";
import { ExportCsv } from "@/modules/expense/ExportCsv";
import { vnToday } from "@/modules/reminders/schedule";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Input, Label, Select } from "@/components/ui/form";

export const metadata: Metadata = { title: "Sổ thu chi", robots: { index: false } };
export const dynamic = "force-dynamic";

const CATEGORIES = ["Ăn uống", "Đi lại", "Nhà cửa", "Hóa đơn", "Mua sắm", "Sức khỏe", "Học hành", "Giải trí", "Hiếu hỉ", "Lương", "Thu khác", "Khác"];

export default async function ExpensePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { user } = await requireToolPage("expense", "/expense");
  const today = vnToday();
  const wanted = (await searchParams).month ?? "";
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(wanted) ? wanted : today.toISOString().slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const range = { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) };
  const items = await db.expense.findMany({ where: { userId: user.id, date: range }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] });

  const total = (kind: "IN" | "OUT") => items.filter((i) => i.kind === kind).reduce((s, i) => s + i.amount, 0);
  const income = total("IN");
  const spent = total("OUT");
  const byCategory = Object.entries(
    items.filter((i) => i.kind === "OUT").reduce<Record<string, number>>((acc, i) => ({ ...acc, [i.category]: (acc[i.category] ?? 0) + i.amount }), {}),
  ).sort((a, b) => b[1] - a[1]);
  const shift = (by: number) => new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
  const dm = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Sổ thu chi · tháng {m}/{y}</h1>
        <nav className="flex gap-3 text-sm">
          <Link className="text-primary" href={`?month=${shift(-1)}`}>← Tháng trước</Link>
          <Link className="text-primary" href={`?month=${shift(1)}`}>Tháng sau →</Link>
        </nav>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[["Thu", income, "text-emerald-600"], ["Chi", spent, "text-red-600"], ["Còn lại", income - spent, income - spent < 0 ? "text-red-600" : ""]].map(([label, value, tone]) => (
          <div key={String(label)} className="rounded-xl border bg-card p-4 shadow-xs">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className={`mt-1 text-xl font-bold ${tone}`}>{formatVnd(Number(value))}</p>
          </div>
        ))}
      </div>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">Ghi nhanh</h2>
        <ActionForm action={addExpense} submitLabel="Ghi" className="mt-3">
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-5">
            <div><Label htmlFor="kind">Loại</Label><Select id="kind" name="kind" defaultValue="OUT"><option value="OUT">Chi</option><option value="IN">Thu</option></Select></div>
            <div><Label htmlFor="amount">Số tiền (₫)</Label><Input id="amount" name="amount" inputMode="numeric" required placeholder="50.000" /></div>
            <div><Label htmlFor="category">Nhóm</Label><Select id="category" name="category">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></div>
            <div><Label htmlFor="date">Ngày</Label><Input id="date" name="date" type="date" defaultValue={today.toISOString().slice(0, 10)} required /></div>
            <div><Label htmlFor="note">Ghi chú</Label><Input id="note" name="note" maxLength={200} /></div>
          </div>
        </ActionForm>
      </section>

      {byCategory.length > 0 && (
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">Tiền đi đâu</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {byCategory.map(([category, amount]) => (
              <li key={category}>
                <div className="flex justify-between"><span>{category}</span><span>{formatVnd(amount)} · {Math.round((amount / spent) * 100)}%</span></div>
                <div className="mt-1 h-2 rounded bg-muted"><div className="h-2 rounded bg-primary" style={{ width: `${(amount / spent) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Chi tiết</h2>
          {items.length > 0 && <ExportCsv name={`thu-chi-${month}.csv`} rows={[["Ngày", "Loại", "Nhóm", "Số tiền", "Ghi chú"], ...items.map((i) => [i.date.toISOString().slice(0, 10), i.kind === "IN" ? "Thu" : "Chi", i.category, String(i.amount), i.note])]} />}
        </div>
        <ul className="divide-y rounded-xl border bg-card shadow-xs">
          {items.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <span className="min-w-0 truncate"><span className="text-muted-foreground">{dm(i.date)}</span> · {i.category}{i.note && <span className="text-muted-foreground"> · {i.note}</span>}</span>
              <span className="flex shrink-0 items-center gap-2">
                <b className={i.kind === "IN" ? "text-emerald-600" : ""}>{i.kind === "IN" ? "+" : "−"}{formatVnd(i.amount)}</b>
                <ConfirmButton variant="ghost" label="Xóa" confirm="Xóa khoản này?" action={deleteExpense.bind(null, i.id)} />
              </span>
            </li>
          ))}
          {items.length === 0 && <li className="p-4 text-sm text-muted-foreground">Tháng này chưa ghi khoản nào.</li>}
        </ul>
      </section>
    </main>
  );
}
