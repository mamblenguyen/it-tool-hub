import Link from "next/link";
import { getCurrentUser } from "@/core/auth/session";

export const CALCULATORS = [
  { href: "/tinh/luong", title: "Tính lương thực nhận", description: "Lương gross sang net: bảo hiểm, thuế thu nhập cá nhân, giảm trừ gia cảnh." },
  { href: "/tinh/lai-vay", title: "Tính lãi vay", description: "Lịch trả nợ theo dư nợ giảm dần hoặc trả đều hằng tháng." },
  { href: "/tinh/tien-dien", title: "Tính tiền điện", description: "Tiền điện sinh hoạt theo biểu giá bậc thang mới." },
] as const;

/** Khung chung của các máy tính công khai: người chưa đăng nhập thấy lời mời dùng Hub. */
export async function CalculatorPage({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:px-8">
      <nav className="flex flex-wrap gap-4 text-sm">
        {CALCULATORS.map((c) => <Link key={c.href} href={c.href} className="text-primary hover:underline">{c.title}</Link>)}
      </nav>
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
      {!user && (
        <p className="rounded-xl border bg-card p-4 text-sm">
          Muốn được nhắc đóng tiền điện, ghi sổ thu chi, xem lịch âm? <Link href="/pricing" className="font-medium text-primary underline">Dùng IT Tool Hub</Link>
        </p>
      )}
    </main>
  );
}
