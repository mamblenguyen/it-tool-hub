import type { Metadata } from "next";
import Link from "@/components/link";
import { CALCULATORS, CALCULATOR_GROUPS } from "@/modules/calculators/CalculatorPage";

export const metadata: Metadata = {
  title: "Tiện ích tính toán",
  description: "Tính lương thực nhận, lãi vay, lãi kép, BMI, tuổi âm lịch, đổi đơn vị, quy đổi tiền tệ, máy tính khoa học, đổi lịch âm, calo, ngày dự sinh, GPA và nhiều tiện ích khác. Miễn phí, không cần đăng nhập.",
};

export default function CalculatorsIndex() {
  return (
    <main className="mx-auto max-w-4xl space-y-8 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Tiện ích tính toán</h1>
        <p className="mt-1 text-sm text-muted-foreground">Miễn phí, không cần đăng nhập. Phép tính chạy ngay trên trình duyệt; các mục tra cứu lấy dữ liệu từ nguồn ngoài qua máy chủ Hub.</p>
      </div>
      {CALCULATOR_GROUPS.map((group) => (
        <section key={group} aria-labelledby={`g-${group}`}>
          <h2 id={`g-${group}`} className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{group}</h2>
          <ul className="grid gap-4 md:grid-cols-3">
            {CALCULATORS.filter((c) => c.group === group).map((c) => (
              <li key={c.href}>
                <Link href={c.href} className="block h-full rounded-xl border bg-card p-5 shadow-xs hover:bg-muted">
                  <span className="block font-semibold">{c.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{c.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
