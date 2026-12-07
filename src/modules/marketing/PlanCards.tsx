import Link from "next/link";
import { Check } from "lucide-react";
import { db } from "@/core/db";
import { formatVnd } from "@/core/billing-model";
import { getTool } from "@/core/tools/registry";
import { Button } from "@/components/ui/button";

const SHOWN = 8;

export const activePlans = () => db.plan.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { priceMonthly: "asc" }] });

/** Thẻ giá dùng chung cho trang chủ và /pricing. */
export function PlanCards({ plans, open, trialDays, isCustomer, signedIn }: { plans: Awaited<ReturnType<typeof activePlans>>; open: boolean; trialDays: number; isCustomer: boolean; signedIn: boolean }) {
  if (!plans.length) return <p className="text-muted-foreground">Chưa có gói nào đang bán.</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {plans.map((p) => {
        const names = p.tools.map((key) => `${getTool(key)?.name ?? key}${key === "ai-image-studio" ? ` (${p.aiPerDay} ảnh/ngày)` : ""}`);
        const item = (text: string) => (
          <li key={text} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> <span>{text}</span></li>
        );
        return (
          <section key={p.id} className="flex flex-col rounded-xl border bg-card p-5 shadow-sm">
            <h3 className="text-lg font-semibold">{p.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
            <div className="mt-4">
              {p.isFree && <p className="text-2xl font-bold">Miễn phí</p>}
              {p.priceMonthly > 0 && <p className="text-2xl font-bold">{formatVnd(p.priceMonthly)} <span className="text-sm font-normal text-muted-foreground">/ tháng</span></p>}
              {p.priceYearly > 0 && <p className={p.priceMonthly > 0 ? "text-sm text-muted-foreground" : "text-2xl font-bold"}>{formatVnd(p.priceYearly)} / năm</p>}
            </div>
            <div className="mt-4 flex-1 text-sm">
              <ul className="space-y-1.5">
                {item(p.maxMembers === 1 ? "1 tài khoản" : `Tối đa ${p.maxMembers} tài khoản`)}
                {names.slice(0, SHOWN).map(item)}
              </ul>
              {names.length > SHOWN && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-primary">Và {names.length - SHOWN} công cụ khác</summary>
                  <ul className="mt-2 space-y-1.5">{names.slice(SHOWN).map(item)}</ul>
                </details>
              )}
            </div>
            {open ? (
              <Button asChild className="mt-5" variant={p.isFree ? "outline" : "default"}>
                <Link href={isCustomer ? "/billing" : `/register?plan=${p.id}`}>
                  {p.isFree ? "Dùng miễn phí" : trialDays > 0 && !signedIn ? `Dùng thử ${trialDays} ngày` : "Mua gói"}
                </Link>
              </Button>
            ) : (
              <p className="mt-5 text-center text-sm text-muted-foreground">Sắp mở đăng ký</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
