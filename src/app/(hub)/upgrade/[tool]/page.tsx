import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/core/db";
import { requirePageUser } from "@/core/auth/session";
import { formatVnd } from "@/core/billing-model";
import { getTool, isToolKey } from "@/core/tools/registry";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Mở khóa tool", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function UpgradePage({ params }: { params: Promise<{ tool: string }> }) {
  const { tool: key } = await params;
  const user = await requirePageUser(`/upgrade/${key}`);
  const tool = getTool(key);
  if (!tool || !isToolKey(key)) notFound();
  if (user.tools[key]) redirect(tool.href);
  const plans = await db.plan.findMany({ where: { active: true, isFree: false, tools: { has: key } }, orderBy: [{ position: "asc" }, { priceMonthly: "asc" }] });

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      {tool.thumbnail && (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh bìa SVG tĩnh
        <img src={tool.thumbnail} alt="" className="w-full rounded-xl border" />
      )}
      <div>
        <h1 className="text-2xl font-bold">{tool.name}</h1>
        <p className="mt-2 text-muted-foreground">{tool.description}</p>
      </div>
      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">Có trong gói</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {plans.map((p) => (
            <li key={p.id} className="flex justify-between gap-3">
              <span>{p.name}</span>
              <span className="text-muted-foreground">{p.priceMonthly > 0 ? `${formatVnd(p.priceMonthly)} / tháng` : `${formatVnd(p.priceYearly)} / năm`}</span>
            </li>
          ))}
          {plans.length === 0 && <li className="text-muted-foreground">Chưa có gói nào bán tool này.</li>}
        </ul>
        {user.isCustomer && user.workspaceRole === "OWNER" && plans.length > 0 && <Button asChild className="mt-4"><Link href="/billing">Nâng cấp gói</Link></Button>}
        {user.isCustomer && user.workspaceRole !== "OWNER" && <p className="mt-3 text-sm text-muted-foreground">Nhờ chủ tài khoản của đội nâng cấp gói.</p>}
        {!user.isCustomer && <p className="mt-3 text-sm text-muted-foreground">Liên hệ Super Admin để được cấp quyền.</p>}
      </section>
    </main>
  );
}
