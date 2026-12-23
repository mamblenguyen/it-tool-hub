import Link from "@/components/link";
import { getCurrentUser } from "@/core/auth/session";
import { CALCULATORS } from "./catalog";

export { CALCULATORS, CALCULATOR_GROUPS } from "./catalog";

/** Khung chung của các tiện ích công khai: người chưa đăng nhập thấy lời mời dùng Hub. */
export async function CalculatorPage({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  const user = await getCurrentUser();
  // hơn 20 tiện ích: thanh trên chỉ liệt kê các tiện ích cùng nhóm
  const group = CALCULATORS.find((c) => c.title === title)?.group;
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:px-8">
      <nav aria-label="Các tiện ích" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link href="/tinh" className="font-medium text-primary hover:underline">← Tất cả tiện ích</Link>
        {CALCULATORS.filter((c) => c.group === group).map((c) => (
          <Link key={c.href} href={c.href} aria-current={c.title === title ? "page" : undefined} className={c.title === title ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground hover:underline"}>
            {c.title}
          </Link>
        ))}
      </nav>
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
      {!user && (
        <p className="rounded-xl border bg-card p-4 text-sm">
          Muốn được nhắc đóng tiền điện, ghi sổ thu chi, xem lịch âm? <Link href="/" className="font-medium text-primary underline">Dùng IT Tool Hub</Link> · <Link href="/donate" className="underline">Ủng hộ</Link>
        </p>
      )}
    </main>
  );
}
