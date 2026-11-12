"use client";

import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PRIORITY_HEX, PRIORITY_LABELS, PRIORITY_ORDER, STATUS_HEX, STATUS_LABELS, STATUS_ORDER, isOverdue } from "@/modules/tasks/model";
import { useTasks } from "@/modules/tasks/components/tasks-provider";

// Theme tokens work inside SVG attributes, so axes and tooltips follow light/dark mode.
const AXIS = "var(--muted-foreground)";
const GRID = "var(--border)";
const tooltip = {
  contentStyle: { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)" },
  labelStyle: { color: "var(--popover-foreground)" },
  itemStyle: { color: "var(--popover-foreground)" },
  cursor: { fill: "var(--muted)" },
};
const panel = "rounded-xl border bg-card p-5 shadow-xs";

export default function AnalyticsPage() {
  const { tasks, people } = useTasks();

  const d = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === "DONE").length;
    const topics = Array.from(new Set(tasks.map((t) => t.topic)));
    return {
      total,
      rate: total ? Math.round((done / total) * 100) : 0,
      overdue: tasks.filter(isOverdue).length,
      critical: tasks.filter((t) => t.priority === "CRITICAL" && t.status !== "DONE").length,
      byStatus: STATUS_ORDER.map((s) => ({ key: s, name: STATUS_LABELS[s], value: tasks.filter((t) => t.status === s).length })),
      byPriority: PRIORITY_ORDER.map((p) => ({ key: p, name: PRIORITY_LABELS[p], value: tasks.filter((t) => t.priority === p).length })).filter((x) => x.value > 0),
      byMember: people
        .map((p) => {
          const own = tasks.filter((t) => t.assigneeId === p.id);
          return { name: p.name, "Hoàn thành": own.filter((t) => t.status === "DONE").length, "Chưa xong": own.filter((t) => t.status !== "DONE").length, n: own.length };
        })
        .filter((x) => x.n > 0),
      byTopic: topics
        .map((topic) => {
          const own = tasks.filter((t) => t.topic === topic);
          const ok = own.filter((t) => t.status === "DONE").length;
          return { topic, total: own.length, done: ok, pct: Math.round((ok / own.length) * 100) };
        })
        .sort((a, b) => b.total - a.total),
    };
  }, [tasks, people]);

  const kpis = [
    { label: "Tỷ lệ hoàn thành", value: `${d.rate}%`, color: "text-cyan-600 dark:text-cyan-300" },
    { label: "Tổng công việc", value: d.total, color: "text-violet-600 dark:text-violet-300" },
    { label: "Đang quá hạn", value: d.overdue, color: "text-amber-600 dark:text-amber-300" },
    { label: "Khẩn cấp chưa xong", value: d.critical, color: "text-rose-600 dark:text-rose-300" },
  ];

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className={panel}>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">{k.label}</p>
            <p className={`mt-2 text-3xl font-bold ${k.color}`}>{k.value}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className={panel}>
          <h2 className="mb-4 font-semibold">Số công việc theo trạng thái</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.byStatus}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                <XAxis dataKey="name" stroke={AXIS} tickLine={false} axisLine={false} fontSize={12} />
                <YAxis stroke={AXIS} tickLine={false} axisLine={false} allowDecimals={false} fontSize={12} />
                <Tooltip {...tooltip} formatter={(v) => [`${v} việc`, "Số lượng"]} />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {d.byStatus.map((x) => <Cell key={x.key} fill={STATUS_HEX[x.key]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className={panel}>
          <h2 className="mb-4 font-semibold">Mức độ ưu tiên</h2>
          <div className="h-64">
            {d.byPriority.length === 0 ? (
              <p className="pt-20 text-center text-sm text-muted-foreground">Chưa có dữ liệu.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={d.byPriority} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3} stroke="none">
                    {d.byPriority.map((x) => <Cell key={x.key} fill={PRIORITY_HEX[x.key]} />)}
                  </Pie>
                  <Tooltip {...tooltip} formatter={(v, n) => [`${v} việc`, n]} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className={panel}>
          <h2 className="mb-4 font-semibold">Công việc theo người phụ trách</h2>
          <div className="h-64">
            {d.byMember.length === 0 ? (
              <p className="pt-20 text-center text-sm text-muted-foreground">Chưa có công việc nào được giao.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.byMember}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                  <XAxis dataKey="name" stroke={AXIS} tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis stroke={AXIS} tickLine={false} axisLine={false} allowDecimals={false} fontSize={12} />
                  <Tooltip {...tooltip} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Hoàn thành" stackId="a" fill={STATUS_HEX.DONE} />
                  <Bar dataKey="Chưa xong" stackId="a" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
        <div className={panel}>
          <h2 className="mb-4 font-semibold">Tiến độ theo chủ đề</h2>
          {d.byTopic.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có dữ liệu.</p>
          ) : (
            <div className="space-y-4">
              {d.byTopic.map((r) => (
                <div key={r.topic}>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span>{r.topic}</span>
                    <span className="text-muted-foreground">{r.done}/{r.total} xong · {r.pct}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500" style={{ width: `${r.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
