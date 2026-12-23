import Link from "@/components/link";
import { BellRing, Calculator, CalendarDays, FileText, QrCode, ScanLine, SquareKanban, Wallet } from "lucide-react";
import { getBillingSettings, signupOpen } from "@/core/billing";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { ThemeGrid } from "@/components/theme/ThemePicker";
import { DonateCard } from "@/modules/donate/DonateCard";
import { qrImageUrl } from "@/modules/qr-pay/banks";

const FEATURES = [
  { icon: CalendarDays, title: "Mở mỗi sáng", text: "Ngày âm dương, giờ hoàng đạo, thời tiết, việc cần làm và tin nổi bật trên một màn hình." },
  { icon: BellRing, title: "Không quên ngày quan trọng", text: "Giỗ, sinh nhật theo âm lịch, tiền điện, đáo hạn bảo hiểm: điện thoại tự nhắc." },
  { icon: Wallet, title: "Biết tiền đi đâu", text: "Ghi thu chi trong vài giây, xem tỷ lệ từng nhóm và xuất ra Excel." },
  { icon: QrCode, title: "Nhận và chia tiền", text: "Tạo mã QR nhận chuyển khoản, chia tiền ăn chơi cho cả nhóm." },
  { icon: ScanLine, title: "Giấy tờ gọn gàng", text: "Chụp hồ sơ thành PDF, chuyển PDF sang Word, so sánh hai bản hợp đồng." },
  { icon: SquareKanban, title: "Làm việc theo đội", text: "Bảng công việc, lịch hạn chót và tài liệu riêng cho nhóm của bạn." },
] as const;

const CALCULATORS = [
  { href: "/tinh/luong", label: "Tính lương thực nhận" },
  { href: "/tinh/lai-vay", label: "Tính lãi vay" },
  { href: "/tinh/lai-kep", label: "Tính lãi kép" },
  { href: "/tinh/tuoi", label: "Tính tuổi, tuổi âm lịch" },
  { href: "/tinh/bmi", label: "Tính BMI" },
  { href: "/tinh/ty-gia", label: "Quy đổi tiền tệ" },
  { href: "/tinh", label: "Xem tất cả tiện ích →" },
] as const;

/** Trang chủ cho người chưa đăng nhập: giới thiệu, đăng ký miễn phí và ủng hộ. */
export async function Landing() {
  const settings = await getBillingSettings();
  const open = signupOpen(settings);

  return (
    <main className="min-h-screen">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo nhỏ, đã có kích thước cố định */}
            <img src="/icons/icon-192.png" alt="" width={32} height={32} className="size-8 rounded-lg" /> IT Tool Hub
          </Link>
          <nav className="ml-auto flex items-center gap-4 text-sm">
            <a href="#tinh-nang" className="hidden text-muted-foreground hover:text-foreground sm:inline">Tính năng</a>
            <a href="#ung-ho" className="text-muted-foreground hover:text-foreground">Ủng hộ</a>
            <Link href="/tin-tuc" className="text-muted-foreground hover:text-foreground">Tin tức</Link>
            <ThemeToggle />
            <Button asChild size="sm" variant="outline"><Link href="/login">Đăng nhập</Link></Button>
          </nav>
        </div>
      </header>

      <section className="bg-gradient-to-br from-blue-500/10 via-transparent to-violet-500/10">
        <div className="mx-auto max-w-3xl px-4 py-16 text-center md:py-24">
          <h1 className="text-4xl font-bold tracking-tight md:text-5xl">Một ứng dụng cho việc hằng ngày và công việc</h1>
          <p className="mt-4 text-lg text-muted-foreground">Lịch âm, nhắc việc, thu chi, giấy tờ, quản lý công việc. Dùng trên điện thoại và máy tính.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {open && <Button asChild><Link href="/register">Đăng ký miễn phí</Link></Button>}
            <Button asChild variant={open ? "outline" : "default"}><Link href="/tinh">Dùng thử tiện ích</Link></Button>
          </div>
        </div>
      </section>

      <section id="tinh-nang" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-12">
        <h2 className="text-center text-2xl font-bold">Dùng để làm gì</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="rounded-xl border bg-card p-5 shadow-xs">
              <f.icon className="size-6 text-primary" />
              <h3 className="mt-3 font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y bg-muted/40">
        <div className="mx-auto max-w-6xl px-4 py-10 text-center">
          <h2 className="flex items-center justify-center gap-2 text-xl font-semibold"><Calculator className="size-5" /> Dùng ngay, không cần đăng ký</h2>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {CALCULATORS.map((c) => <Button key={c.href} asChild variant="outline"><Link href={c.href}>{c.label}</Link></Button>)}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-12">
        <h2 className="text-center text-2xl font-bold">Chọn giao diện bạn thích</h2>
        <p className="mb-6 mt-2 text-center text-muted-foreground">Từ đơn giản đến cực ngầu. Bấm để xem thử ngay trên trang này.</p>
        <ThemeGrid className="sm:grid-cols-2 lg:grid-cols-4" />
      </section>

      <section id="ung-ho" className="mx-auto max-w-3xl scroll-mt-16 px-4 py-12 text-center">
        <h2 className="text-2xl font-bold">Miễn phí cho mọi người</h2>
        <p className="mt-2 text-muted-foreground">Không gói, không hạn dùng. Nếu thấy có ích, bạn có thể ủng hộ để duy trì máy chủ.</p>
        {qrImageUrl(settings.BANK_ID, settings.BANK_ACCOUNT) ? (
          <div className="mt-6 text-left">
            <DonateCard bank={settings.BANK_ID} account={settings.BANK_ACCOUNT} name={settings.BANK_ACCOUNT_NAME} />
          </div>
        ) : (
          <Button asChild variant="outline" className="mt-5"><Link href="/donate">Ủng hộ tác giả</Link></Button>
        )}
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-6 text-sm text-muted-foreground">
          <FileText className="size-4" />
          <Link href="/terms" className="underline">Điều khoản sử dụng</Link>
          <Link href="/privacy" className="underline">Chính sách dữ liệu</Link>
          {settings.CONTACT && <span>Hỗ trợ: {settings.CONTACT}</span>}
        </div>
      </footer>
    </main>
  );
}
