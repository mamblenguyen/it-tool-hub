import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { TOOLS, roleLabel } from "@/core/tools/registry";
import type { HubUser } from "@/core/auth/session";
import { cn } from "@/core/utils";
import {
  ACTIVITY_VERB,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  STATUS_LABELS,
  STATUS_ORDER,
  daysUntilDue,
  formatDayMonth,
  formatRelative,
  type ActivityKind,
  type ProjectStatus,
} from "@/modules/tasks/model";
import type { DashboardData } from "../service";
import { HxClock } from "./clock";
import { BootLog, MatrixRain, MiniTerminal } from "./effects";

const GREEN = "text-[var(--hx-green)]";
const CYAN = "text-[var(--hx-cyan)]";
const AMBER = "text-[var(--hx-amber)]";
const RED = "text-[var(--hx-red)]";
const MUTED = "text-muted-foreground";

function Panel({ title, tag, href, children, className }: { title: string; tag?: string; href?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("hx-panel p-4", className)}>
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="hx-title">┌─[ {title} ]</h2>
        {href ? (
          <Link href={href} className="inline-flex items-center gap-1 text-[0.65rem] uppercase tracking-widest text-muted-foreground transition hover:text-[var(--hx-green)]">
            {tag ?? "mở"} <ArrowRight className="size-3" />
          </Link>
        ) : (
          tag && <span className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">{tag}</span>
        )}
      </header>
      {children}
    </section>
  );
}

function Kpi({ label, value, tone = GREEN, hint, href }: { label: string; value: number | string; tone?: string; hint?: string; href: string }) {
  return (
    <Link href={href} className="hx-panel group relative block overflow-hidden p-3 transition hover:border-[var(--hx-green)]">
      <span className="hx-sweep opacity-0 group-hover:opacity-100" />
      <p className="text-[0.62rem] uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
      <p className={cn("hx-num mt-1 text-3xl font-bold leading-none", tone)}>{value}</p>
      {hint && <p className="mt-1.5 truncate text-[0.65rem] text-muted-foreground">{hint}</p>}
    </Link>
  );
}

/** [██████░░░░] dạng chữ, hợp phong cách terminal */
function Bar({ pct, width = 16, tone = GREEN }: { pct: number; width?: number; tone?: string }) {
  const on = Math.round((Math.max(0, Math.min(100, pct)) / 100) * width);
  return (
    <span className="whitespace-pre font-mono text-xs">
      <span className={MUTED}>[</span>
      <span className={tone}>{"█".repeat(on)}</span>
      <span className="text-muted-foreground/40">{"░".repeat(width - on)}</span>
      <span className={MUTED}>]</span>
    </span>
  );
}

const SPARK = "▁▂▃▄▅▆▇█";
const spark = (v: number[]) => {
  const max = Math.max(1, ...v);
  return v.map((n) => (n === 0 ? "▁" : SPARK[Math.min(7, Math.ceil((n / max) * 7))])).join("");
};

const dueLabel = (d: string | null) => {
  if (!d) return { text: "không hạn", tone: MUTED };
  const n = daysUntilDue({ dueDate: d }) ?? 0;
  if (n < 0) return { text: `trễ ${-n} ngày`, tone: RED };
  if (n === 0) return { text: "hôm nay", tone: AMBER };
  if (n <= 3) return { text: `còn ${n} ngày`, tone: AMBER };
  return { text: formatDayMonth(d), tone: MUTED };
};

const priTone = { LOW: MUTED, MEDIUM: CYAN, HIGH: AMBER, CRITICAL: RED } as const;
const stTone = { TODO: MUTED, IN_PROGRESS: AMBER, REVIEW: CYAN, DONE: GREEN } as const;

const hhmm = (iso: string) => new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));

/* ---------- Banner ASCII ---------- */
const GLYPH: Record<string, string[]> = {
  I: [" ___ ", "|_ _|", " | | ", " | | ", "|___|"],
  T: [" _____ ", "|_   _|", "  | |  ", "  | |  ", "  |_|  "],
  O: ["  ___  ", " / _ \\ ", "| | | |", "| |_| |", " \\___/ "],
  L: [" _     ", "| |    ", "| |    ", "| |___ ", "|_____|"],
  H: [" _   _ ", "| | | |", "| |_| |", "|  _  |", "|_| |_|"],
  U: [" _   _ ", "| | | |", "| | | |", "| |_| |", " \\___/ "],
  B: [" ____  ", "| __ ) ", "|  _ \\ ", "| |_) |", "|____/ "],
  " ": ["   ", "   ", "   ", "   ", "   "],
};
const BANNER = Array.from({ length: 5 }, (_, r) => [..."IT TOOL HUB"].map((c) => GLYPH[c][r]).join("")).join("\n");

/* ---------- Mức đe dọa (suy ra từ số liệu thật) ---------- */
function threat(d: DashboardData) {
  let score = 0;
  const why: string[] = [];
  if (d.tasks) {
    score += d.tasks.overdue * 2 + d.tasks.criticalOpen;
    if (d.tasks.overdue) why.push(`${d.tasks.overdue} việc quá hạn`);
    if (d.tasks.criticalOpen) why.push(`${d.tasks.criticalOpen} việc khẩn cấp chưa xong`);
  }
  if (d.system && d.system.dbMs === null) {
    score += 8;
    why.push("database không phản hồi");
  }
  if (d.autopilot && !d.autopilot.online) {
    score += 1;
    why.push("worker Autopilot offline");
  }
  const lvl = score === 0 ? 5 : score <= 2 ? 4 : score <= 5 ? 3 : score <= 9 ? 2 : 1;
  const name = { 5: "AN TOÀN", 4: "ỔN ĐỊNH", 3: "CHÚ Ý", 2: "CAO", 1: "NGHIÊM TRỌNG" }[lvl];
  const tone = lvl >= 4 ? GREEN : lvl === 3 ? AMBER : RED;
  return { lvl, name, tone, why };
}

function ThreatPanel({ d }: { d: DashboardData }) {
  const t = threat(d);
  return (
    <Panel title="THREAT LEVEL" tag="theo số liệu thật">
      <p className={cn("hx-num text-4xl font-bold leading-none", t.tone)}>DEFCON {t.lvl}</p>
      <p className={cn("mt-1 text-xs font-semibold uppercase tracking-[0.25em]", t.tone)}>{t.name}</p>
      <div className={cn("mt-3 flex gap-1", t.tone)} aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={cn("h-2 flex-1 rounded-sm", n >= t.lvl ? "bg-current" : "bg-muted")} />
        ))}
      </div>
      <ul className="mt-3 space-y-0.5 text-[0.7rem] text-muted-foreground">
        {t.why.length ? t.why.map((w) => <li key={w}>▸ {w}</li>) : <li>▸ không có cảnh báo nào</li>}
      </ul>
    </Panel>
  );
}

function Radar({ mods }: { mods: { key: string; name: string; game: boolean }[] }) {
  const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (
    <Panel title="RADAR" tag={`${mods.length} tín hiệu`}>
      <div className="relative mx-auto aspect-square w-full max-w-44">
        <div className="absolute inset-0 rounded-full border" />
        <div className="absolute inset-[16%] rounded-full border border-dashed" />
        <div className="absolute inset-[33%] rounded-full border" />
        <div className="absolute inset-x-0 top-1/2 h-px bg-[var(--border)]" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-[var(--border)]" />
        <div className="hx-radar-sweep" />
        {mods.map((m) => {
          const h = hash(m.key);
          const ang = ((h % 360) * Math.PI) / 180;
          const rad = 18 + (((h >>> 9) % 100) / 100) * 28;
          return (
            <span
              key={m.key}
              title={m.name}
              className={cn("hx-blip absolute size-1.5 rounded-full bg-current", m.game ? AMBER : GREEN)}
              style={{ left: `${50 + Math.cos(ang) * rad}%`, top: `${50 + Math.sin(ang) * rad}%`, animationDelay: `${(h % 40) / 10}s` }}
            />
          );
        })}
      </div>
      <p className="mt-3 text-center text-[0.65rem] uppercase tracking-widest text-muted-foreground">xanh = tool · vàng = game</p>
    </Panel>
  );
}

function Heatmap({ heat }: { heat: { key: string; n: number }[] }) {
  const max = Math.max(1, ...heat.map((h) => h.n));
  const total = heat.reduce((a, b) => a + b.n, 0);
  return (
    <Panel title="ACTIVITY MAP" tag={`${total} hoạt động · 14 tuần`} href="/tasks/history" className="lg:col-span-2">
      <div className="grid grid-flow-col grid-rows-7 gap-[3px]" role="img" aria-label={`Bản đồ hoạt động 14 tuần, tổng ${total} hoạt động`}>
        {heat.map((h) => (
          <span key={h.key} title={`${formatDayMonth(h.key)}: ${h.n} hoạt động`} className="hx-cell" style={{ opacity: h.n === 0 ? 0.08 : 0.25 + (h.n / max) * 0.75 }} />
        ))}
      </div>
      <p className="mt-3 flex items-center justify-end gap-1.5 text-[0.65rem] text-muted-foreground">
        ít
        {[0.08, 0.3, 0.5, 0.75, 1].map((o) => (
          <span key={o} className="hx-cell inline-block w-3" style={{ opacity: o }} />
        ))}
        nhiều
      </p>
    </Panel>
  );
}

function Ticker({ items }: { items: string[] }) {
  if (!items.length) return null;
  const row = (
    <div className="flex shrink-0 items-center gap-8 pr-8">
      {items.map((t, i) => (
        <span key={i} className="whitespace-nowrap">
          <span className={GREEN}>◆</span> {t}
        </span>
      ))}
    </div>
  );
  return (
    <div className="hx-panel mb-4 overflow-hidden px-3 py-1.5 text-[0.7rem] text-muted-foreground" aria-label="Hoạt động mới nhất">
      <div className="hx-marquee" aria-hidden>
        {row}
        {row}
      </div>
    </div>
  );
}

function TasksSection({ t, who }: { t: NonNullable<DashboardData["tasks"]>; who: string }) {
  const pct = t.total ? Math.round((t.counts.DONE / t.total) * 100) : 0;
  const week = t.doneByDay.map((d) => d.n);
  const doneWeek = week.reduce((a, b) => a + b, 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Tổng công việc" value={t.total} href="/tasks/board" hint={`${pct}% hoàn thành`} />
        <Kpi label="Đang làm" value={t.counts.IN_PROGRESS} tone={AMBER} href="/tasks/board" />
        <Kpi label="Chờ duyệt" value={t.counts.REVIEW} tone={CYAN} href="/tasks/board" />
        <Kpi label="Quá hạn" value={t.overdue} tone={t.overdue ? RED : GREEN} href="/tasks/board" hint={t.overdue ? "cần xử lý ngay" : "không có việc trễ"} />
        <Kpi label="Đến hạn 7 ngày" value={t.dueSoon} tone={t.dueSoon ? AMBER : GREEN} href="/tasks/calendar" />
        <Kpi label="Xong 7 ngày qua" value={doneWeek} href="/tasks/analytics" hint={spark(week)} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title="TIẾN ĐỘ" tag={`${pct}%`} href="/tasks/analytics">
          <ul className="space-y-2.5 text-xs">
            {STATUS_ORDER.map((s) => (
              <li key={s} className="flex items-center gap-2">
                <span className={cn("w-24 shrink-0", stTone[s])}>{STATUS_LABELS[s]}</span>
                <Bar pct={t.total ? (t.counts[s] / t.total) * 100 : 0} width={14} tone={stTone[s]} />
                <span className="hx-num ml-auto">{t.counts[s]}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-dashed pt-3 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
            7 ngày qua · <span className={cn("text-sm normal-case tracking-normal", GREEN)}>{spark(week)}</span>
          </p>
        </Panel>

        <Panel title="DỰ ÁN" tag={`${t.projects.length} dự án`} href="/tasks/projects" className="lg:col-span-2">
          {t.projects.length === 0 ? (
            <p className="text-xs text-muted-foreground">$ chưa có dự án nào</p>
          ) : (
            <ul className="space-y-1 text-xs">
              {t.projects.map((p) => {
                const pc = p.total ? Math.round((p.done / p.total) * 100) : 0;
                return (
                  <li key={p.id}>
                    <Link href="/tasks/projects" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded px-1 py-1 transition hover:bg-accent">
                      <span className="min-w-0 flex-1 basis-40 truncate font-semibold text-foreground">{p.name}</span>
                      <span className={cn("hidden w-28 shrink-0 sm:block", MUTED)}>{PROJECT_STATUS_LABELS[p.status as ProjectStatus] ?? p.status}</span>
                      <Bar pct={pc} width={12} tone={pc >= 100 ? GREEN : pc >= 50 ? CYAN : AMBER} />
                      <span className="hx-num w-9 text-right">{pc}%</span>
                      <span className={cn("w-12 text-right", MUTED)}>
                        {p.done}/{p.total}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title={`VIỆC CỦA ${who.toUpperCase()}`} tag={`${t.mine.length} việc`} href="/tasks/board" className="lg:col-span-2">
          {t.mine.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              $ không có việc nào đang giao cho bạn <span className="hx-caret" />
            </p>
          ) : (
            <ul className="space-y-1 text-xs">
              {t.mine.map((m) => {
                const d = dueLabel(m.dueDate);
                return (
                  <li key={m.id}>
                    <Link href="/tasks/board" className="flex items-center gap-3 rounded px-1 py-1 transition hover:bg-accent">
                      <span className={cn("w-14 shrink-0 uppercase", priTone[m.priority])}>[{PRIORITY_LABELS[m.priority].slice(0, 4)}]</span>
                      <span className="min-w-0 flex-1 truncate text-foreground">{m.title}</span>
                      <span className={cn("hidden max-w-32 truncate md:block", MUTED)}>{m.project}</span>
                      <span className={cn("hidden w-20 shrink-0 text-right sm:block", stTone[m.status])}>{STATUS_LABELS[m.status]}</span>
                      <span className={cn("w-20 shrink-0 text-right", d.tone)}>{d.text}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="NHẬT KÝ DỰ ÁN" tag="mới nhất" href="/tasks/history">
          {t.activity.length === 0 ? (
            <p className="text-xs text-muted-foreground">$ chưa có hoạt động</p>
          ) : (
            <ul className="space-y-1.5 text-[0.7rem] leading-snug">
              {t.activity.map((a) => (
                <li key={a.id} className="flex gap-2">
                  <span className={cn("shrink-0", MUTED)}>{hhmm(a.at)}</span>
                  <span className="min-w-0">
                    <span className={CYAN}>{a.actor}</span> <span className={MUTED}>{ACTIVITY_VERB[a.kind as ActivityKind] ?? a.kind}</span> <span className="text-foreground">{a.subject}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function Row({ k, v, tone, dot }: { k: string; v: string; tone?: string; dot?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className={MUTED}>{k}</dt>
      <dd className={cn("hx-num flex items-center gap-1.5 font-semibold", tone)}>
        {dot && <span className="hx-dot size-1.5 rounded-full bg-current" />}
        {v}
      </dd>
    </div>
  );
}

function SystemPanels({ d }: { d: DashboardData }) {
  const { system: s, autopilot: ap, news } = d;
  if (!s && !ap && !news) return null;
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      {s && (
        <Panel title="SYSTEM" tag="super admin" href="/admin/audit">
          <dl className="space-y-1.5 text-xs">
            <Row k="database" v={s.dbMs === null ? "OFFLINE" : `ONLINE · ${s.dbMs} ms`} tone={s.dbMs === null ? RED : s.dbMs > 500 ? AMBER : GREEN} dot />
            <Row k="tài khoản hoạt động" v={String(s.users)} />
            <Row k="sự kiện 24 giờ" v={String(s.audit24h)} tone={CYAN} />
          </dl>
          <p className="mb-1.5 mt-3 border-t border-dashed pt-3 text-[0.65rem] uppercase tracking-widest text-muted-foreground">audit stream</p>
          <ul className="space-y-1 text-[0.68rem] leading-snug">
            {s.audit.map((a) => (
              <li key={a.id} className="flex gap-2">
                <span className={cn("shrink-0", MUTED)}>{hhmm(a.at)}</span>
                <span className="min-w-0 truncate">
                  <span className={CYAN}>{a.who}</span> <span className={MUTED}>{a.tool}.</span>
                  {a.action}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {ap && (
        <Panel title="AUTOPILOT" tag="worker vps" href="/autopilot">
          <dl className="space-y-1.5 text-xs">
            <Row k="worker" v={ap.online ? (ap.paused ? "ONLINE · TẠM DỪNG" : "ONLINE") : "OFFLINE"} tone={ap.online ? (ap.paused ? AMBER : GREEN) : RED} dot />
            <Row k="đang chạy" v={String(ap.running)} tone={ap.running ? AMBER : undefined} />
            <Row k="chờ chạy / duyệt" v={String(ap.waiting)} />
            <Row k="phiên bản" v={ap.version || "—"} />
            <Row k="lần thấy cuối" v={ap.seenAt ? formatRelative(ap.seenAt) : "chưa từng"} />
          </dl>
        </Panel>
      )}

      {news && (
        <Panel title="NEWS FEED" tag={news.date ?? "chưa có tin"} href="/news">
          {news.items.length === 0 ? (
            <p className="text-xs text-muted-foreground">$ chưa có bản tin nào. Mở Bản tin để cập nhật.</p>
          ) : (
            <ul className="space-y-2 text-xs leading-snug">
              {news.items.map((n) => (
                <li key={n.id} className="flex gap-2">
                  <span className={cn("shrink-0", n.sourceCount > 1 ? GREEN : MUTED)}>▸</span>
                  <Link href="/news" className="min-w-0 transition hover:text-[var(--hx-green)]">
                    <span className="line-clamp-2 text-foreground">{n.title}</span>
                    <span className="text-[0.65rem] text-muted-foreground">{n.sourceCount > 1 ? `${n.sourceCount} báo` : n.publisher}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {news.lastRunAt && <p className="mt-3 text-[0.65rem] text-muted-foreground">cập nhật {formatRelative(news.lastRunAt)}</p>}
        </Panel>
      )}
    </div>
  );
}

export function HackerDashboard({ user, data, hrefs, denied }: { user: HubUser; data: DashboardData; hrefs: Partial<Record<string, string>>; denied?: string }) {
  const available = TOOLS.filter((t) => user.tools[t.key]);
  const locked = TOOLS.filter((t) => !user.tools[t.key]);
  const host = user.email.split("@")[0].replace(/[^a-z0-9._-]/gi, "").toLowerCase() || "user";
  const mods = [
    ...available.map((t) => ({ key: t.key, name: t.name, href: hrefs[t.key] ?? t.href })),
    ...(user.systemRole === "SUPER_ADMIN" ? [{ key: "admin", name: "Quản trị Hub", href: "/admin/users" }] : []),
  ];
  type Tag = "OK" | "WARN" | "FAIL" | "INFO";
  const boot: { tag: Tag; text: string }[] = [
    { tag: "INFO", text: `hub kernel · ${host}@it-tool-hub` },
    { tag: "OK", text: `xác thực: ${user.systemRole === "SUPER_ADMIN" ? "root (super admin)" : "người dùng thường"}` },
    ...(data.system ? [{ tag: (data.system.dbMs === null ? "FAIL" : "OK") as Tag, text: data.system.dbMs === null ? "database không phản hồi" : `database online · ${data.system.dbMs} ms` }] : []),
    ...(data.autopilot ? [{ tag: (data.autopilot.online ? "OK" : "WARN") as Tag, text: data.autopilot.online ? "worker autopilot online" : "worker autopilot offline" }] : []),
    ...(data.tasks ? [{ tag: (data.tasks.overdue ? "WARN" : "OK") as Tag, text: data.tasks.overdue ? `${data.tasks.overdue} việc quá hạn cần xử lý` : `${data.tasks.total} việc, không có việc trễ` }] : []),
    { tag: "OK", text: `${available.length} module sẵn sàng` },
  ];
  const ticker = [
    ...(data.tasks?.activity.map((a) => `${hhmm(a.at)} ${a.actor} ${ACTIVITY_VERB[a.kind as ActivityKind] ?? a.kind} ${a.subject}`) ?? []),
    ...(data.system?.audit.map((a) => `${hhmm(a.at)} ${a.who} ${a.tool}.${a.action}`) ?? []),
    ...(data.news?.items.slice(0, 3).map((n) => `TIN: ${n.title}`) ?? []),
  ];
  const who = user.name.trim().split(/\s+/).slice(-1)[0] || user.name;
  return (
    <div className="hx">
      <MatrixRain />
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8">
        <header className="hx-panel mb-4 flex flex-wrap items-end justify-between gap-4 p-4 md:p-5">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              <span className={GREEN}>{host}@it-tool-hub</span>:<span className={CYAN}>~</span>$ whoami
            </p>
            <pre aria-hidden className={cn("hx-glow my-2 hidden overflow-hidden text-[0.5rem] leading-[1.05] sm:block md:text-[0.6rem]", GREEN)}>
              {BANNER}
            </pre>
            <h1 className="hx-glow text-xl font-bold text-foreground md:text-2xl">
              <span className="hx-glitch" data-text={user.name}>
                {user.name}
              </span>
              <span className="hx-caret" />
            </h1>
            <p className="mt-1 text-[0.7rem] uppercase tracking-widest text-muted-foreground">
              {user.systemRole === "SUPER_ADMIN" ? "root · super admin" : "user"} · {available.length}/{TOOLS.length} module · <kbd className="rounded border px-1">Ctrl K</kbd> lệnh nhanh
            </p>
          </div>
          <HxClock />
        </header>

        {denied && (
          <p role="alert" className={cn("hx-panel mb-4 p-3 text-xs", AMBER)}>
            [!] truy cập bị từ chối: <strong>{denied}</strong>. Hãy liên hệ Super Admin để được cấp quyền.
          </p>
        )}

        <Ticker items={ticker} />

        <div className="mb-4 grid gap-4 lg:grid-cols-2">
          <Panel title="BOOT LOG" tag="trạng thái phiên">
            <BootLog lines={boot} />
          </Panel>
          <Panel title="TERMINAL" tag="gõ help">
            <MiniTerminal modules={mods} user={`${host}@it-tool-hub`} />
          </Panel>
        </div>

        {data.tasks ? (
          <TasksSection t={data.tasks} who={who} />
        ) : (
          <p className="hx-panel p-4 text-xs text-muted-foreground">$ chưa có quyền dùng module Công việc, nên khối dự án và công việc bị ẩn.</p>
        )}

        <div className="mt-4 grid gap-4 lg:grid-cols-4">
          <ThreatPanel d={data} />
          <Radar mods={available.map((t) => ({ key: t.key, name: t.name, game: t.category === "game" }))} />
          {data.tasks && <Heatmap heat={data.tasks.heat} />}
        </div>

        <SystemPanels d={data} />

        <Panel title="MODULES" tag={`${available.length} khả dụng`} className="mt-4">
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {available.map((t) => (
              <li key={t.key}>
                <Link href={hrefs[t.key] ?? t.href} className="group flex items-center gap-3 rounded border border-transparent px-2 py-2 transition hover:border-border hover:bg-accent">
                  <t.icon className={cn("size-4 shrink-0", t.category === "game" ? AMBER : GREEN)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-foreground">{t.name}</span>
                    <span className="block text-[0.6rem] uppercase tracking-widest text-muted-foreground">
                      {t.category === "game" ? "game" : "tool"} · {roleLabel(t.key, user.tools[t.key] ?? "")}
                    </span>
                  </span>
                  <ArrowRight className="size-3 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-[var(--hx-green)]" />
                </Link>
              </li>
            ))}
            {user.systemRole === "SUPER_ADMIN" && (
              <li>
                <Link href="/admin/users" className="group flex items-center gap-3 rounded border border-dashed px-2 py-2 transition hover:bg-accent">
                  <ShieldCheck className={cn("size-4 shrink-0", AMBER)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-foreground">Quản trị Hub</span>
                    <span className="block text-[0.6rem] uppercase tracking-widest text-muted-foreground">root · tài khoản, quyền, nhật ký</span>
                  </span>
                </Link>
              </li>
            )}
          </ul>
          {locked.length > 0 && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-dashed pt-3 text-[0.65rem] text-muted-foreground">
              <Lock className="size-3" /> chưa có quyền:
              {locked.map((t) => (
                <span key={t.key}>{t.name}</span>
              ))}
            </p>
          )}
        </Panel>

        <p className="mt-6 text-center text-[0.65rem] uppercase tracking-[0.25em] text-muted-foreground">── it tool hub · mọi hoạt động đều được ghi nhật ký ──</p>
      </main>
    </div>
  );
}
