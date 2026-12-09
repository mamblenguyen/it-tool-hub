import Link from "next/link";
import { Check } from "lucide-react";
import { db } from "@/core/db";
import { formatVnd, planTools, salePeriods } from "@/core/billing-model";
import { getTool, TOOLS } from "@/core/tools/registry";
import { Button } from "@/components/ui/button";

const SHOWN = 8;

export const activePlans = () => db.plan.findMany({ where: { active: true }, orderBy: [{ isFree: "desc" }, { position: "asc" }] });

type PlanRow = Awaited<ReturnType<typeof activePlans>>[number];

const PERIOD_SUFFIX = { LIFETIME: "trả một lần, dùng mãi", YEAR: "/ năm", MONTH: "/ tháng" } as const;

/** Thẻ giá dùng chung cho trang chủ và /pricing: một gói miễn phí và một gói trả phí trọn bộ. */
export function PlanCards({ plans, open, trialDays, isCustomer, signedIn }: { plans: PlanRow[]; open: boolean; trialDays: number; isCustomer: boolean; signedIn: boolean }) {
  if (!plans.length) return <p className="text-muted-foreground">Chưa có gói nào đang bán.</p>;
  return (
    <div className="mx-auto grid max-w-3xl gap-5 sm:grid-cols-2">
      {plans.map((p) => {
        const sale = salePeriods(p);
        const tools = planTools(p);
        const names = tools.map((key) => getTool(key)?.name ?? key);
        const item = (text: string) => (
          <li key={text} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> <span>{text}</span></li>
        );
        const canBuy = p.isFree || sale.length > 0;
        return (
          <section key={p.id} className={`flex flex-col rounded-xl border bg-card p-5 shadow-sm ${p.isFree ? "" : "border-primary/50 ring-1 ring-primary/20"}`}>
            <h3 className="text-lg font-semibold">{p.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
            <div className="mt-4 space-y-0.5">
              {p.isFree && <p className="text-2xl font-bold">Miễn phí</p>}
              {!p.isFree && sale.length === 0 && <p className="text-lg font-semibold text-muted-foreground">Giá sẽ được cập nhật</p>}
              {!p.isFree && sale.map((o, i) => (
                <p key={o.period} className={i === 0 ? "text-2xl font-bold" : "text-sm text-muted-foreground"}>
                  {formatVnd(o.price)} <span className={i === 0 ? "text-sm font-normal text-muted-foreground" : ""}>{PERIOD_SUFFIX[o.period]}</span>
                </p>
              ))}
            </div>
            <div className="mt-4 flex-1 text-sm">
              <ul className="space-y-1.5">
                {item(p.maxMembers === 1 ? "1 tài khoản" : `Tối đa ${p.maxMembers} tài khoản`)}
                {p.allTools && item(`Toàn bộ ${TOOLS.length} công cụ, kể cả công cụ mới thêm sau này`)}
                {p.allTools && p.aiPerDay > 0 && item(`${p.aiPerDay} ảnh AI mỗi ngày`)}
                {!p.allTools && names.slice(0, SHOWN).map(item)}
              </ul>
              {!p.allTools && names.length > SHOWN && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-primary">Và {names.length - SHOWN} công cụ khác</summary>
                  <ul className="mt-2 space-y-1.5">{names.slice(SHOWN).map(item)}</ul>
                </details>
              )}
              {p.isFree && <p className="mt-3 text-xs text-muted-foreground">Cùng các tiện ích tính toán miễn phí: lương, lãi vay, BMI, tuổi, tỷ giá...</p>}
            </div>
            {open && canBuy ? (
              <Button asChild className="mt-5" variant={p.isFree ? "outline" : "default"}>
                <Link href={isCustomer ? "/billing" : `/register?plan=${p.id}`}>
                  {p.isFree ? "Dùng miễn phí" : trialDays > 0 && !signedIn ? `Dùng thử ${trialDays} ngày` : "Mua ngay"}
                </Link>
              </Button>
            ) : (
              <p className="mt-5 text-center text-sm text-muted-foreground">{canBuy ? "Sắp mở đăng ký" : "Chưa mở bán"}</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
