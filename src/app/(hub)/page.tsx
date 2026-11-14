import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Command, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { requirePageUser } from "@/core/auth/session";
import { TOOLS, TOOL_CATEGORY_LABEL, getTool, roleLabel } from "@/core/tools/registry";
import { configString, getToolConfig } from "@/core/tool-settings";
import { ADMIN_NAV, TOOL_NAV } from "@/components/shell/nav";
import { Badge } from "@/components/ui/form";
import { cn } from "@/core/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "IT Tool Hub" } };

const greeting = () => {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()));
  return h < 11 ? "Chào buổi sáng" : h < 14 ? "Chào buổi trưa" : h < 18 ? "Chào buổi chiều" : "Chào buổi tối";
};

/** Thẻ công cụ / trò chơi trên trang chủ. Link con theo vai trò (vd. Content Studio) chỉ hiện với người có quyền. */
function ToolCard({ tool, role, href = tool.href }: { tool: (typeof TOOLS)[number]; role: string; href?: string }) {
  const links = TOOL_NAV[tool.key].filter((l) => !l.roles || l.roles.includes(role)).slice(0, 4);
  return (
    <li className="group flex flex-col rounded-xl border bg-card shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
      <Link href={href} className="flex flex-1 flex-col p-5">
        {"thumbnail" in tool && tool.thumbnail && (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh SVG tĩnh nhỏ, không cần tối ưu
          <img src={tool.thumbnail} alt="" loading="lazy" className="-mx-5 -mt-5 mb-4 aspect-[2/1] w-[calc(100%+2.5rem)] max-w-none rounded-t-xl object-cover" />
        )}
        <div className="flex items-center gap-3">
          <span className={cn("grid size-11 place-items-center rounded-xl", tool.accent)}>
            <tool.icon className="size-5" />
          </span>
          <div className="min-w-0">
            <h3 className="font-semibold">{tool.name}</h3>
            <Badge tone="blue" className="mt-0.5">{roleLabel(tool.key, role)}</Badge>
            {"badge" in tool && tool.badge && <Badge tone="amber" className="ml-1 mt-0.5">{tool.badge}</Badge>}
          </div>
          <ArrowRight className="ml-auto size-4 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-foreground" />
        </div>
        <p className="mt-3 flex-1 text-sm text-muted-foreground">{tool.description}</p>
      </Link>
      <div className="flex flex-wrap gap-1.5 border-t px-5 py-3">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="inline-flex items-center gap-1 rounded-md bg-muted/60 px-2 py-1 text-xs text-muted-foreground transition hover:bg-accent hover:text-accent-foreground">
            <l.icon className="size-3" /> {l.label}
          </Link>
        ))}
      </div>
    </li>
  );
}

export default async function HubHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requirePageUser("/");
  const { denied } = await searchParams;
  const deniedName = denied === "admin" ? "Quản trị Hub" : denied ? getTool(denied)?.name : undefined;
  const available = TOOLS.filter((t) => user.tools[t.key]);
  // Trang mở ra khi bấm thẻ Công việc (cài đặt TASKS_DEFAULT_VIEW); mục "Tổng quan" trong menu vẫn là /tasks.
  const tasksView = user.tools.tasks ? configString(await getToolConfig("tasks"), "TASKS_DEFAULT_VIEW") : "overview";
  const hrefs: Partial<Record<string, string>> = { tasks: tasksView === "overview" ? "/tasks" : `/tasks/${tasksView}` };
  const locked = TOOLS.filter((t) => !user.tools[t.key]);
  const availableTools = available.filter((t) => t.category !== "game");
  const availableGames = available.filter((t) => t.category === "game");
  const today = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <section className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-blue-500/10 via-violet-500/5 to-emerald-500/10 p-6 md:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-violet-500/15 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-20 left-1/3 size-56 rounded-full bg-blue-500/10 blur-3xl" />
        <p className="text-sm capitalize text-muted-foreground">{today}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight md:text-3xl">
          {greeting()}, {user.name} <span className="inline-block">👋</span>
        </h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">Chọn một công cụ ở thanh bên trái hoặc bên dưới. Một tài khoản dùng chung cho tất cả công cụ của công ty.</p>
        <p className="mt-4 inline-flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1 text-xs text-muted-foreground">
          <Command className="size-3.5" /> Mẹo: nhấn <kbd className="rounded border bg-background px-1 font-mono">Ctrl K</kbd> để chuyển nhanh tới bất kỳ trang nào
        </p>
      </section>

      {deniedName && (
        <p role="alert" className="mt-6 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
          Tài khoản của bạn chưa được cấp quyền vào <strong>{deniedName}</strong>. Hãy liên hệ Super Admin để được cấp quyền.
        </p>
      )}

      <h2 className="mt-10 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{TOOL_CATEGORY_LABEL.tool} của bạn</h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {availableTools.map((t) => (
          <ToolCard key={t.key} tool={t} role={user.tools[t.key] ?? ""} href={hrefs[t.key]} />
        ))}
        {user.systemRole === "SUPER_ADMIN" && (
          <li className="group flex flex-col rounded-xl border border-dashed bg-card transition hover:-translate-y-0.5 hover:shadow-md">
            <Link href="/admin/users" className="flex flex-1 flex-col p-5">
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh SVG tĩnh nhỏ, không cần tối ưu */}
              <img src="/thumbnails/admin.svg" alt="" loading="lazy" className="-mx-5 -mt-5 mb-4 aspect-[2/1] w-[calc(100%+2.5rem)] max-w-none rounded-t-xl object-cover" />
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-300">
                  <ShieldCheck className="size-5" />
                </span>
                <h3 className="font-semibold">Quản trị Hub</h3>
                <ArrowRight className="ml-auto size-4 text-muted-foreground transition group-hover:translate-x-1" />
              </div>
              <p className="mt-3 flex-1 text-sm text-muted-foreground">Tạo tài khoản, cấp quyền theo từng công cụ, khóa tài khoản, xem nhật ký hoạt động.</p>
            </Link>
            <div className="flex flex-wrap gap-1.5 border-t px-5 py-3">
              {ADMIN_NAV.map((l) => (
                <Link key={l.href} href={l.href} className="inline-flex items-center gap-1 rounded-md bg-muted/60 px-2 py-1 text-xs text-muted-foreground transition hover:bg-accent hover:text-accent-foreground">
                  <l.icon className="size-3" /> {l.label}
                </Link>
              ))}
            </div>
          </li>
        )}
      </ul>

      {availableGames.length > 0 && (
        <>
          <h2 className="mt-10 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{TOOL_CATEGORY_LABEL.game} · vừa chơi vừa học</h2>
          <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {availableGames.map((t) => (
              <ToolCard key={t.key} tool={t} role={user.tools[t.key] ?? ""} href={hrefs[t.key]} />
            ))}
          </ul>
        </>
      )}

      {available.length === 0 && (
        <p className="mt-4 rounded-xl border border-dashed p-8 text-center text-muted-foreground">Bạn chưa được cấp quyền vào công cụ nào. Hãy liên hệ Super Admin.</p>
      )}

      {locked.length > 0 && (
        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Công cụ & trò chơi khác (chưa có quyền)</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {locked.map((t) => (
              <li key={t.key} className="flex items-center gap-3 rounded-xl border bg-muted/30 p-4 text-muted-foreground">
                <t.icon className="size-5" />
                <span className="text-sm font-medium">{t.name}</span>
                <Lock className="ml-auto size-4" aria-label="Chưa có quyền" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-10 flex items-center gap-2 text-xs text-muted-foreground">
        <Sparkles className="size-3.5" /> Cần thêm công cụ? Góp ý với đội IT — mỗi công cụ mới sẽ tự xuất hiện ở thanh bên trái.
      </p>
    </main>
  );
}
