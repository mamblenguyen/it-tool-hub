"use client";

import { useState } from "react";
import Link from "@/components/link";
import { History, ListTodo, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form";
import {
  PROJECT_STATUS_LABELS,
  canDeleteProject,
  canEditProject,
  hasPendingRequest,
  isProjectMember,
  type ProjectDTO,
  type ProjectStatus,
} from "@/modules/tasks/model";
import { approveProjectAccess, createProject, deleteProject, requestProjectAccess, updateProject } from "@/modules/tasks/actions";
import { Avatar } from "@/modules/tasks/components/avatar";
import { useTasks } from "@/modules/tasks/components/tasks-provider";
import { Modal } from "@/modules/tasks/components/modal";
import { ActivityFeed } from "@/modules/tasks/components/activity-feed";

function ProjectForm({ initial, onDone }: { initial?: ProjectDTO; onDone: () => void }) {
  const { mutate } = useTasks();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [status, setStatus] = useState<ProjectStatus>(initial?.status ?? "ACTIVE");
  const [saving, setSaving] = useState(false);
  return (
    <form
      className="grid gap-3 rounded-xl border border-primary/30 bg-primary/[0.03] p-4 md:grid-cols-[1fr_2fr_auto_auto] md:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim() || saving) return;
        setSaving(true);
        const ok = await mutate(
          () => (initial ? updateProject(initial.id, { name, description, status }) : createProject({ name, description })),
          initial ? "Đã lưu dự án" : `Đã tạo dự án "${name.trim()}"`,
        );
        setSaving(false);
        if (ok) onDone();
      }}
    >
      <div>
        <Label htmlFor="p-name">Tên dự án</Label>
        <Input id="p-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Ra mắt sản phẩm Q1" required />
      </div>
      <div>
        <Label htmlFor="p-desc">Mô tả</Label>
        <Textarea id="p-desc" rows={1} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Mục tiêu, phạm vi của dự án..." />
      </div>
      {initial ? (
        <div>
          <Label htmlFor="p-status">Trạng thái</Label>
          <Select id="p-status" value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
            {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABELS[s]}</option>)}
          </Select>
        </div>
      ) : (
        <span className="hidden md:block" />
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onDone}><X className="size-4" /> Hủy</Button>
        <Button type="submit" disabled={saving || !name.trim()}>{saving ? "Đang lưu..." : initial ? "Lưu" : "Tạo dự án"}</Button>
      </div>
    </form>
  );
}

export default function ProjectsPage() {
  const { projects, tasks, viewer, person, mutate } = useTasks();
  const [history, setHistory] = useState<ProjectDTO | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Tổng cộng <strong className="text-foreground">{projects.length}</strong> dự án</p>
        {!creating && <Button onClick={() => setCreating(true)}><Plus className="size-4" /> Tạo dự án</Button>}
      </div>

      {creating && <ProjectForm onDone={() => setCreating(false)} />}

      {projects.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Chưa có dự án nào. Bấm “Tạo dự án” để bắt đầu.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            if (editing === p.id) return <div key={p.id} className="md:col-span-2 xl:col-span-3"><ProjectForm initial={p} onDone={() => setEditing(null)} /></div>;
            const approved = p.members.filter((m) => m.state === "APPROVED");
            const pending = p.members.filter((m) => m.state === "PENDING");
            const owner = person(p.ownerId);
            const member = isProjectMember(viewer, p);
            const canEdit = canEditProject(viewer, p);
            return (
              <article key={p.id} className="flex flex-col rounded-xl border bg-card p-4 shadow-xs">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="grid size-10 place-items-center rounded-xl bg-accent text-sm font-bold text-accent-foreground">{p.name.slice(0, 2).toUpperCase()}</span>
                  <span className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">{PROJECT_STATUS_LABELS[p.status]}</span>
                </div>
                <h2 className="font-semibold">{p.name}</h2>
                <p className="mt-1 flex-1 text-sm text-muted-foreground">{p.description || "Chưa có mô tả."}</p>
                {(() => {
                  const own = tasks.filter((t) => t.projectId === p.id);
                  const done = own.filter((t) => t.status === "DONE").length;
                  const pct = own.length ? Math.round((done / own.length) * 100) : 0;
                  return (
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>{own.length ? `${done}/${own.length} việc hoàn thành` : "Chưa có công việc"}</span>
                        {own.length > 0 && <span className="font-medium text-foreground">{pct}%</span>}
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })()}
                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex -space-x-1.5">
                    {approved.slice(0, 5).map((m) => <Avatar key={m.userId} id={m.userId} name={person(m.userId)?.name} />)}
                  </span>
                  <span>{approved.length} thành viên · chủ dự án: {owner?.name ?? "—"}</span>
                </div>

                {canEdit && pending.length > 0 && (
                  <div className="mt-3 space-y-1 rounded-lg border border-violet-500/30 bg-violet-500/5 p-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">Xin tham gia ({pending.length})</p>
                    {pending.map((m) => (
                      <button key={m.userId} type="button" onClick={() => mutate(() => approveProjectAccess(p.id, m.userId), "Đã duyệt thành viên")} className="flex w-full justify-between rounded px-1.5 py-1 text-sm hover:bg-violet-500/10">
                        <span>{person(m.userId)?.name ?? "Người dùng"}</span>
                        <span className="font-semibold text-violet-700 dark:text-violet-300">Duyệt</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {member ? (
                    <span className="rounded-md bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">{p.ownerId === viewer.id ? "Bạn là chủ dự án" : "Bạn là thành viên"}</span>
                  ) : hasPendingRequest(viewer, p.members) ? (
                    <span className="rounded-md bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-800 dark:text-amber-200">Đang chờ duyệt</span>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => mutate(() => requestProjectAccess(p.id), "Đã gửi yêu cầu tham gia")}>Xin tham gia</Button>
                  )}
                  <span className="ml-auto flex flex-wrap gap-1">
                    <Button size="sm" variant="ghost" asChild><Link href={`/tasks/board?view=list&project=${p.id}`}><ListTodo className="size-3.5" /> Công việc</Link></Button>
                    <Button size="sm" variant="ghost" onClick={() => setHistory(p)}><History className="size-3.5" /> Lịch sử</Button>
                    {canEdit && <Button size="sm" variant="ghost" onClick={() => setEditing(p.id)}><Pencil className="size-3.5" /> Sửa</Button>}
                    {canDeleteProject(viewer, p) &&
                      (() => {
                        const count = tasks.filter((t) => t.projectId === p.id).length;
                        // every task belongs to a project: a project with tasks cannot be deleted (the server refuses too)
                        return (
                          <span title={count ? `Dự án còn ${count} công việc — chuyển hoặc xóa các việc trước khi xóa dự án` : undefined}>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              disabled={count > 0}
                              onClick={() => window.confirm(`Xóa dự án "${p.name}"? Lịch sử của dự án cũng bị xóa.`) && mutate(() => deleteProject(p.id), "Đã xóa dự án")}
                            >
                              <Trash2 className="size-3.5" /> Xóa
                            </Button>
                          </span>
                        );
                      })()}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {history && (
        <Modal size="lg" title={`Lịch sử: ${history.name}`} subtitle="Thay đổi của dự án và mọi công việc thuộc dự án" onClose={() => setHistory(null)}>
          <ActivityFeed filter={{ projectId: history.id }} />
        </Modal>
      )}
    </section>
  );
}
