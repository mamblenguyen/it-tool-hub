"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "@/core/utils";
import { Button } from "@/components/ui/button";
import type { AccountDTO, ProjectDTO } from "../model";
import { deleteProject, updateProject } from "../actions";
import type { Act } from "./task-card";

export const inputCls = "h-9 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Chọn tài khoản GitHub cho dự án; trống = đăng nhập GitHub sẵn có trên máy worker */
export function GithubSelect({ accounts, value, onChange, className }: { accounts: AccountDTO[]; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <select className={cn(inputCls, className)} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Tài khoản GitHub của dự án">
      <option value="">GitHub mặc định của máy worker</option>
      {accounts.filter((a) => a.kind === "github").map((a) => <option key={a.id} value={a.id}>{a.label}{a.login ? ` (@${a.login})` : ""}</option>)}
    </select>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-lg border bg-background/50 p-4">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      {hint && <p className="-mt-1 text-xs text-muted-foreground">{hint}</p>}
      {children}
    </fieldset>
  );
}

/** Cài đặt riêng của một dự án. `key={project.id}` ở nơi gọi để chuyển dự án thì form được tạo lại. */
export function ProjectSettings({ project, accounts, act, onDeleted }: { project: ProjectDTO; accounts: AccountDTO[]; act: Act; onDeleted: () => void }) {
  const [name, setName] = useState(project.name);
  const [checks, setChecks] = useState(project.checks.join("\n"));
  const [setup, setSetup] = useState(project.setup);
  const [push, setPush] = useState(project.push);
  const [pr, setPr] = useState(project.pr);
  const [autoScan, setAutoScan] = useState(project.autoScan);
  const [github, setGithub] = useState(project.githubAccountId ?? "");

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => updateProject({ id: project.id, name, checks: checks.split("\n").map((c) => c.trim()).filter(Boolean), setup, push, pr, autoScan, githubAccountId: github || null }));
        }}
      >
        <Section title="Thông tin">
          <label className="block text-xs font-medium">Tên dự án<input className={cn(inputCls, "mt-1 w-full")} value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} /></label>
          <p className="break-all text-xs text-muted-foreground">Nguồn: {project.source}{project.path && project.path !== project.source ? ` → ${project.path}` : ""} · nhánh gốc: {project.baseBranch}</p>
        </Section>

        <Section title="Kiểm tra trước khi commit" hint="Các lệnh này chạy trên máy worker. Claude phải qua hết mới được commit. Chỉ người có vai trò điều khiển Autopilot mới sửa được.">
          <label className="block text-xs font-medium">
            Lệnh kiểm tra (mỗi dòng một lệnh)
            <textarea className={cn(inputCls, "mt-1 h-24 w-full py-2 font-mono text-xs")} value={checks} onChange={(e) => setChecks(e.target.value)} placeholder={"npm run typecheck\nnpm test"} />
          </label>
          <label className="block text-xs font-medium">
            Lệnh cài đặt trước khi làm (tuỳ chọn, vd. npm ci)
            <input className={cn(inputCls, "mt-1 w-full font-mono text-xs")} value={setup} onChange={(e) => setSetup(e.target.value)} maxLength={300} />
          </label>
        </Section>

        <Section title="GitHub">
          <label className="block text-xs font-medium">
            Tài khoản dùng để clone, push và mở PR
            <GithubSelect accounts={accounts} value={github} onChange={setGithub} className="mt-1 w-full" />
          </label>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} /> Tự push nhánh</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={pr} disabled={!push} onChange={(e) => setPr(e.target.checked)} /> Tự mở Pull Request</label>
          </div>
        </Section>

        <Section title="Quét tự động">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={autoScan} onChange={(e) => setAutoScan(e.target.checked)} /> Mỗi ngày Claude quét dự án, viết báo cáo và đề xuất việc</label>
        </Section>

        <Button type="submit">Lưu cài đặt</Button>
      </form>

      <Section title="Xóa dự án" hint="Chỉ xóa dự án và các việc của nó khỏi Autopilot. Code trên máy worker và GitHub không bị đụng tới.">
        <Button variant="outline" className="text-destructive" onClick={() => confirm(`Xóa "${project.name}" khỏi Autopilot?`) && act(() => deleteProject(project.id), onDeleted)}>
          <Trash2 className="size-4" /> Xóa dự án này
        </Button>
      </Section>
    </div>
  );
}
