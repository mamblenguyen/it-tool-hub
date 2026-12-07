import type { Metadata } from "next";
import Link from "next/link";
import { CALCULATORS } from "@/modules/calculators/CalculatorPage";

export const metadata: Metadata = { title: "Máy tính tiện ích", description: "Tính lương thực nhận, lãi vay, tiền điện." };

export default function CalculatorsIndex() {
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:px-8">
      <h1 className="text-2xl font-bold">Máy tính tiện ích</h1>
      <ul className="grid gap-4 md:grid-cols-3">
        {CALCULATORS.map((c) => (
          <li key={c.href}>
            <Link href={c.href} className="block h-full rounded-xl border bg-card p-5 shadow-xs hover:bg-muted">
              <span className="block font-semibold">{c.title}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{c.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
