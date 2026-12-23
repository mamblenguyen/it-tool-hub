import type { Metadata } from "next";
import Link from "@/components/link";
import { db } from "@/core/db";
import { requirePageUser } from "@/core/auth/session";
import { formatVnd } from "@/core/billing-model";
import { canChiYear, solarToLunar } from "@/modules/calendar/lunar";
import { marksFor } from "@/modules/calendar/holidays";
import { vnToday } from "@/modules/reminders/schedule";
import { canChiDay, formatDay, goodHours } from "@/modules/today/format";
import { Weather } from "@/modules/today/Weather";
import { LetterCard } from "@/modules/letters/LetterCard";
import { LiveClock } from "@/modules/today/LiveClock";
import { getBillingSettings } from "@/core/billing";
import { DonateCard } from "@/modules/donate/DonateCard";
import { qrImageUrl } from "@/modules/qr-pay/banks";

export const metadata: Metadata = { title: "Hôm nay", robots: { index: false } };
export const dynamic = "force-dynamic";

const DAY = 86_400_000;

function Card({ title, href, link, children }: { title: string; href?: string; link?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        {href && <Link href={href} className="text-sm text-primary">{link}</Link>}
      </div>
      <div className="mt-3 text-sm">{children}</div>
    </section>
  );
}

export default async function TodayPage() {
  const user = await requirePageUser("/today");
  const today = vnToday();
  const [d, m, y] = [today.getUTCDate(), today.getUTCMonth() + 1, today.getUTCFullYear()];
  const lunar = solarToLunar(d, m, y);
  const tomorrow = new Date(today.getTime() + DAY);
  const marks = marksFor(m, d, lunar, solarToLunar(tomorrow.getUTCDate(), tomorrow.getUTCMonth() + 1, tomorrow.getUTCFullYear()));

  const [reminders, tasks, news, expenses, donate] = await Promise.all([
    user.tools.reminders
      ? db.reminder.findMany({ where: { userId: user.id, eventDate: { gte: today, lte: new Date(today.getTime() + 14 * DAY) } }, orderBy: { eventDate: "asc" }, take: 6 })
      : null,
    user.tools.tasks
      ? db.task.findMany({
          where: { project: { workspaceId: user.workspaceId }, assigneeId: user.id, status: { not: "DONE" }, dueDate: { lte: today } },
          orderBy: { dueDate: "asc" },
          take: 6,
          select: { id: true, title: true, dueDate: true },
        })
      : null,
    user.tools.news
      ? db.newsItem.findFirst({ orderBy: { date: "desc" }, select: { date: true } }).then((latest) =>
          latest ? db.newsItem.findMany({ where: { date: latest.date }, orderBy: [{ sourceCount: "desc" }, { rank: "asc" }], take: 5, select: { id: true, title: true } }) : [],
        )
      : null,
    user.tools.expense
      ? db.expense.groupBy({ by: ["kind"], where: { userId: user.id, date: { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) } }, _sum: { amount: true } })
      : null,
    getBillingSettings(),
  ]);
  const sum = (kind: "IN" | "OUT") => expenses?.find((e) => e.kind === kind)?._sum.amount ?? 0;
  const days = (date: Date) => Math.round((date.getTime() - today.getTime()) / DAY);

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-6 md:px-8">
      <section className="rounded-xl border bg-gradient-to-br from-blue-500/10 to-violet-500/10 p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Chào {user.name}</p>
            <h1 className="mt-1 text-3xl font-bold">{formatDay(today)}</h1>
            <p className="mt-1">Âm lịch: ngày {lunar.day} tháng {lunar.month}{lunar.leap ? " nhuận" : ""} năm {canChiYear(lunar.year)} · ngày {canChiDay(today)}</p>
            {marks.length > 0 && <p className="mt-1 font-medium text-primary">{marks.map((mark) => mark.label).join(" · ")}</p>}
          </div>
          <LiveClock />
        </div>
        <p className="mt-3 text-sm text-muted-foreground">Giờ hoàng đạo: {goodHours(today).join(", ")}</p>
      </section>

      <LetterCard isAdmin={user.systemRole === "SUPER_ADMIN" && !user.isCustomer} />

      <div className="grid gap-4 md:grid-cols-2">
        <Weather />
        {reminders && (
          <Card title="Sắp tới (14 ngày)" href="/reminders" link="Thêm nhắc">
            <ul className="space-y-2">
              {reminders.map((r) => (
                <li key={r.id} className="flex justify-between gap-2">
                  <span className="truncate">{r.title}</span>
                  <span className="shrink-0 text-muted-foreground">{days(r.eventDate!) === 0 ? "hôm nay" : `còn ${days(r.eventDate!)} ngày`}</span>
                </li>
              ))}
              {reminders.length === 0 && <li className="text-muted-foreground">Chưa có gì. Thêm ngày giỗ, sinh nhật, hạn đóng tiền để được nhắc.</li>}
            </ul>
          </Card>
        )}
        {tasks && (
          <Card title="Việc đến hạn" href="/tasks/board" link="Mở công việc">
            <ul className="space-y-2">
              {tasks.map((t) => (
                <li key={t.id} className="flex justify-between gap-2">
                  <span className="truncate">{t.title}</span>
                  <span className={days(t.dueDate!) < 0 ? "shrink-0 text-destructive" : "shrink-0 text-muted-foreground"}>{days(t.dueDate!) < 0 ? `trễ ${-days(t.dueDate!)} ngày` : "hôm nay"}</span>
                </li>
              ))}
              {tasks.length === 0 && <li className="text-muted-foreground">Không có việc nào đến hạn.</li>}
            </ul>
          </Card>
        )}
        {expenses && (
          <Card title={`Thu chi tháng ${m}`} href="/expense" link="Ghi khoản mới">
            <p className="flex justify-between"><span>Đã chi</span><b>{formatVnd(sum("OUT"))}</b></p>
            <p className="flex justify-between"><span>Đã thu</span><b>{formatVnd(sum("IN"))}</b></p>
          </Card>
        )}
        {news && (
          <Card title="Tin nổi bật" href="/news" link="Xem tất cả">
            <ul className="list-disc space-y-1 pl-4">
              {news.map((n) => <li key={n.id}>{n.title}</li>)}
              {news.length === 0 && <li className="list-none text-muted-foreground">Chưa có bản tin.</li>}
            </ul>
          </Card>
        )}
      </div>
      {qrImageUrl(donate.BANK_ID, donate.BANK_ACCOUNT) && (
        <details className="rounded-xl border bg-card p-5 shadow-xs">
          <summary className="cursor-pointer font-semibold">❤️ Ủng hộ tác giả <span className="text-sm font-normal text-muted-foreground">· mở mã QR và số tài khoản</span></summary>
          <div className="mt-4">
            <DonateCard bank={donate.BANK_ID} account={donate.BANK_ACCOUNT} name={donate.BANK_ACCOUNT_NAME} />
          </div>
        </details>
      )}
      <p className="text-sm text-muted-foreground">
        <Link href="/tools" className="font-medium text-primary">Tất cả công cụ</Link> · Tiện ích nhanh: <Link href="/tinh/gia-hom-nay" className="text-primary">giá hôm nay</Link> · <Link href="/tinh/xo-so" className="text-primary">xổ số</Link> · <Link href="/tinh/luong" className="text-primary">lương</Link> · <Link href="/tinh/lai-vay" className="text-primary">lãi vay</Link> · <Link href="/tinh/tuoi" className="text-primary">tuổi âm lịch</Link> · <Link href="/tinh/ty-gia" className="text-primary">tỷ giá</Link> · <Link href="/tinh" className="text-primary">xem tất cả</Link>
      </p>
    </main>
  );
}
