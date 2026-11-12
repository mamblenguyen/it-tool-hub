"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, Check, Plus, Trash2, X } from "lucide-react";
import { cn } from "@/core/utils";
import {
  DEFAULT_TOPIC,
  PRIORITY_LABELS,
  PRIORITY_ORDER,
  STATUS_DOT,
  STATUS_LABELS,
  STATUS_ORDER,
  STATUS_PILL,
  UNASSIGNED_LABEL,
  canDeleteTask,
  canEditTask,
  canUseProject,
  durationDays,
  formatDate,
  formatTimeline,
  isOverdue,
  type TaskDTO,
  type TaskInput,
  type TaskPriority,
  type TaskStatus,
} from "../model";
import { createTask, deleteTask, updateTask } from "../actions";
import { Avatar } from "./avatar";
import { useTasks } from "./tasks-provider";

const inputCls = "h-9 w-full rounded-md border bg-background px-2.5 text-sm outline-none transition placeholder:text-muted-foreground focus:border-ring focus:ring-[3px] focus:ring-ring/20";
const smallLabel = "mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-muted-foreground";

const emptyDraft = (topic: string, assigneeId: string | null, projectId = ""): TaskInput => ({
  title: "",
  projectId,
  topic,
  description: "",
  status: "TODO",
  priority: "MEDIUM",
  assigneeId,
  dueDate: "",
  startDate: "",
  endDate: "",
});

const toDraft = (t: TaskDTO): TaskInput => ({
  title: t.title,
  projectId: t.projectId,
  topic: t.topic,
  description: t.description,
  status: t.status,
  priority: t.priority,
  assigneeId: t.assigneeId,
  dueDate: t.dueDate ?? "",
  startDate: t.startDate ?? "",
  endDate: t.endDate ?? "",
});

const COLUMNS = ["Công việc", "Phụ trách", "Trạng thái", "Hạn chót", "Thời gian thực hiện", "Ghi chú"];

function EditableRow({
  value,
  onChange,
  onSave,
  onCancel,
  onDelete,
  saving,
  variant,
}: {
  value: TaskInput;
  onChange: (v: TaskInput) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete?: () => void;
  saving: boolean;
  variant: "edit" | "new";
}) {
  const { people, projects, viewer } = useTasks();
  const set = (patch: Partial<TaskInput>) => onChange({ ...value, ...patch });
  // projects the viewer may put tasks into, plus the current one (so it still shows when the viewer is not a member)
  const usable = projects.filter((p) => canUseProject(viewer, p) || p.id === value.projectId);
  const accent = variant === "new" ? "bg-emerald-500/[0.06] shadow-[inset_3px_0_0_0_rgb(16,185,129)]" : "bg-primary/[0.05] shadow-[inset_3px_0_0_0_var(--primary)]";
  const duration = durationDays(value.startDate || null, value.endDate || null);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return onCancel();
    if (e.key !== "Enter") return;
    // In the notes box Enter adds a line; Ctrl/Cmd+Enter saves
    if ((e.target as HTMLElement).tagName === "TEXTAREA" && !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    onSave();
  };

  return (
    <>
      <tr onKeyDown={onKeyDown} className={cn("align-top", accent)}>
        <td className="px-4 pb-2 pt-3">
          <input autoFocus value={value.title} onChange={(e) => set({ title: e.target.value })} placeholder="Tên công việc..." aria-label="Tên công việc" className={inputCls} />
        </td>
        <td className="px-4 pb-2 pt-3">
          <select value={value.assigneeId ?? ""} onChange={(e) => set({ assigneeId: e.target.value || null })} aria-label="Người phụ trách" className={inputCls}>
            <option value="">{UNASSIGNED_LABEL}</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </td>
        <td className="px-4 pb-2 pt-3">
          <select value={value.status} onChange={(e) => set({ status: e.target.value as TaskStatus })} aria-label="Trạng thái" className={inputCls}>
            {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </td>
        <td className="px-4 pb-2 pt-3">
          <input type="date" value={value.dueDate} onChange={(e) => set({ dueDate: e.target.value })} aria-label="Hạn chót" className={inputCls} />
        </td>
        <td className="px-4 pb-2 pt-3">
          <div className="space-y-1.5">
            <label className="flex items-center gap-2">
              <span className="w-14 shrink-0 text-[11px] text-muted-foreground">Bắt đầu</span>
              <input
                type="date"
                value={value.startDate}
                onChange={(e) => {
                  const startDate = e.target.value;
                  // keep the range valid: move the end date forward if needed
                  set({ startDate, endDate: value.endDate && startDate && value.endDate < startDate ? startDate : value.endDate });
                }}
                className={inputCls}
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="w-14 shrink-0 text-[11px] text-muted-foreground">Kết thúc</span>
              <input type="date" value={value.endDate} min={value.startDate || undefined} onChange={(e) => set({ endDate: e.target.value })} className={inputCls} />
            </label>
            {duration !== null && <p className="pl-16 text-[11px] text-muted-foreground">{duration} ngày</p>}
          </div>
        </td>
        <td className="px-4 pb-2 pt-3 text-xs text-muted-foreground">
          <span className="inline-flex h-9 items-center">Nhập ghi chú bên dưới ↓</span>
        </td>
      </tr>
      <tr onKeyDown={onKeyDown} className={cn("border-b", accent)}>
        <td colSpan={6} className="px-4 pb-4 pt-1">
          <div className="flex flex-col gap-4 lg:flex-row">
            <div className="flex-1">
              <label className={smallLabel} htmlFor={`notes-${variant}`}>Ghi chú</label>
              <textarea
                id={`notes-${variant}`}
                value={value.description}
                onChange={(e) => set({ description: e.target.value })}
                rows={4}
                placeholder="Mô tả chi tiết, đường dẫn tài liệu, các bước cần làm..."
                className="w-full resize-y rounded-md border bg-background px-3 py-2.5 text-sm leading-6 outline-none transition placeholder:text-muted-foreground focus:border-ring focus:ring-[3px] focus:ring-ring/20"
              />
            </div>
            <div className="flex w-full shrink-0 flex-col gap-3 lg:w-72">
              <div>
                <label className={smallLabel}>
                  Dự án <span className="text-destructive">*</span>
                </label>
                <select
                  value={value.projectId ?? ""}
                  onChange={(e) => set({ projectId: e.target.value })}
                  aria-label="Dự án"
                  aria-invalid={!value.projectId}
                  required
                  className={cn(inputCls, !value.projectId && "border-amber-500/60 ring-[3px] ring-amber-500/15")}
                >
                  <option value="" disabled>— Chọn dự án —</option>
                  {usable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                {!value.projectId &&
                  (usable.length ? (
                    <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">Mỗi công việc phải thuộc một dự án.</p>
                  ) : (
                    <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                      Bạn chưa là thành viên dự án nào: <Link href="/tasks/projects" className="underline">tạo dự án hoặc xin tham gia</Link>.
                    </p>
                  ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={smallLabel}>Chủ đề</label>
                  <input value={value.topic} onChange={(e) => set({ topic: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className={smallLabel}>Ưu tiên</label>
                  <select value={value.priority} onChange={(e) => set({ priority: e.target.value as TaskPriority })} className={inputCls}>
                    {PRIORITY_ORDER.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
                  </select>
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between gap-2">
                {onDelete ? (
                  <button type="button" onClick={onDelete} className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm text-destructive hover:bg-destructive/10">
                    <Trash2 className="size-4" /> Xóa
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button type="button" onClick={onCancel} className="inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm hover:bg-muted">
                    <X className="size-4" /> Hủy
                  </button>
                  <button
                    type="button"
                    onClick={onSave}
                    disabled={saving || !value.title.trim() || !value.projectId}
                    title={!value.projectId ? "Chọn dự án trước khi lưu" : undefined}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Check className="size-4" /> {variant === "new" ? "Thêm" : "Lưu"}
                  </button>
                </div>
              </div>
              <p className="text-right text-[11px] text-muted-foreground">Ctrl+Enter để lưu · Esc để hủy</p>
            </div>
          </div>
        </td>
      </tr>
    </>
  );
}

/**
 * Something the page asks the table to do once: open an empty "new task" row, or open a task for editing.
 * `key` is unique per request, so the same task can be asked for again later.
 */
export type TableRequest = { kind: "new"; key: string } | { kind: "edit"; id: string; key: string };

export function TaskTable({
  tasks,
  defaultTopic,
  defaultProject,
  request,
}: {
  tasks: TaskDTO[];
  defaultTopic: string;
  /** dự án điền sẵn cho việc mới (khi đang lọc theo một dự án) */
  defaultProject?: string;
  request: TableRequest | null;
}) {
  const { viewer, person, projects, mutate, notify } = useTasks();
  // new tasks start in the filtered project, or in the viewer's only project when there is just one
  const mineProjects = projects.filter((p) => canUseProject(viewer, p));
  const newProjectDefault = defaultProject ?? (mineProjects.length === 1 ? mineProjects[0].id : "");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<TaskInput | null>(null);
  const [newTask, setNewTask] = useState<TaskInput | null>(null);
  const [saving, setSaving] = useState(false);
  const [handledRequest, setHandledRequest] = useState<string | null>(null);

  // Apply a new request while rendering (React's "adjust state when a prop changes" pattern, no effect needed).
  if (request && request.key !== handledRequest) {
    setHandledRequest(request.key);
    const target = request.kind === "edit" ? tasks.find((t) => t.id === request.id) : undefined;
    if (request.kind === "new") {
      setEditingId(null);
      setDraft(null);
      setNewTask((cur) => cur ?? emptyDraft(defaultTopic || DEFAULT_TOPIC, viewer.id, newProjectDefault));
    } else if (target && canEditTask(viewer, target)) {
      setNewTask(null);
      setEditingId(target.id);
      setDraft(toDraft(target));
    }
  }

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const openNewRow = () => {
    cancelEdit();
    setNewTask((cur) => cur ?? emptyDraft(defaultTopic || DEFAULT_TOPIC, viewer.id, newProjectDefault));
  };

  const startEdit = (t: TaskDTO) => {
    if (editingId === t.id) return;
    if (!canEditTask(viewer, t)) {
      notify("Bạn cần được duyệt tham gia trước khi sửa công việc này (bấm “Xin tham gia” ở bảng Kanban).", "error");
      return;
    }
    setNewTask(null);
    setEditingId(t.id);
    setDraft(toDraft(t));
  };

  const saveEdit = async () => {
    if (!editingId || !draft || !draft.title.trim() || !draft.projectId || saving) return;
    setSaving(true);
    const ok = await mutate(() => updateTask(editingId, draft), "Đã lưu thay đổi");
    setSaving(false);
    if (ok) cancelEdit();
  };

  const remove = async () => {
    if (!editingId || !draft) return;
    if (!window.confirm(`Xóa công việc "${draft.title}"? Thao tác này không thể hoàn tác.`)) return;
    if (await mutate(() => deleteTask(editingId), "Đã xóa công việc")) cancelEdit();
  };

  const saveNew = async () => {
    if (!newTask || !newTask.title.trim() || !newTask.projectId || saving) return;
    setSaving(true);
    const ok = await mutate(() => createTask(newTask), `Đã thêm "${newTask.title.trim()}"`);
    setSaving(false);
    // keep an empty row open so the next task can be typed right away
    if (ok) setNewTask({ ...emptyDraft(newTask.topic, newTask.assigneeId, newTask.projectId) });
  };

  const editingTask = editingId ? tasks.find((t) => t.id === editingId) : undefined;

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] table-fixed border-collapse text-left text-sm">
          <colgroup>
            <col className="w-[27%]" />
            <col className="w-[13%]" />
            <col className="w-[13%]" />
            <col className="w-[13%]" />
            <col className="w-[18%]" />
            <col />
          </colgroup>
          <thead>
            <tr className="border-b bg-muted/60 text-[11px] uppercase tracking-wider text-muted-foreground">
              {COLUMNS.map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {tasks.length === 0 && !newTask && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">Không có công việc nào phù hợp. Bấm “Thêm công việc” để tạo mới.</td>
              </tr>
            )}

            {tasks.map((t) => {
              if (editingId === t.id && draft) {
                return (
                  <EditableRow
                    key={t.id}
                    variant="edit"
                    value={draft}
                    onChange={setDraft}
                    saving={saving}
                    onSave={() => void saveEdit()}
                    onCancel={cancelEdit}
                    onDelete={editingTask && canDeleteTask(viewer, editingTask) ? () => void remove() : undefined}
                  />
                );
              }
              const assignee = person(t.assigneeId);
              const overdue = isOverdue(t);
              const duration = durationDays(t.startDate, t.endDate);
              const editable = canEditTask(viewer, t);
              return (
                <tr
                  key={t.id}
                  onClick={() => startEdit(t)}
                  title={editable ? "Bấm để chỉnh sửa" : "Bạn chưa được duyệt tham gia công việc này"}
                  className={cn("border-b transition hover:bg-muted/50", editable ? "cursor-pointer" : "cursor-default")}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-start gap-3">
                      <span className={cn("mt-2 size-2 shrink-0 rounded-full", STATUS_DOT[t.status])} />
                      <div className="min-w-0">
                        <p className="truncate font-medium" title={t.title}>{t.title}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          <span className="mr-1.5 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground">{projects.find((p) => p.id === t.projectId)?.name}</span>
                          {t.topic}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2">
                      <Avatar id={assignee?.id} name={assignee?.name} />
                      <span className="truncate">{assignee?.name ?? UNASSIGNED_LABEL}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex w-full max-w-[130px] items-center justify-center rounded-full px-3 py-1.5 text-xs font-semibold ring-1", STATUS_PILL[t.status])}>
                      {STATUS_LABELS[t.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {t.dueDate ? (
                      <span className={cn("inline-flex items-center gap-1.5", overdue ? "font-medium text-destructive" : "")} title={overdue ? "Đã quá hạn" : undefined}>
                        <CalendarDays className="size-3.5 opacity-70" /> {formatDate(t.dueDate)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {t.startDate || t.endDate ? (
                      <div>
                        <span className="inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary ring-1 ring-primary/20">{formatTimeline(t.startDate, t.endDate)}</span>
                        {duration !== null && <p className="mt-1 pl-1 text-[11px] text-muted-foreground">{duration} ngày</p>}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <p className="truncate text-muted-foreground" title={t.description}>{t.description || "—"}</p>
                  </td>
                </tr>
              );
            })}

            {newTask && (
              <EditableRow variant="new" value={newTask} onChange={setNewTask} saving={saving} onSave={() => void saveNew()} onCancel={() => setNewTask(null)} />
            )}

            <tr>
              <td colSpan={6} className="px-4 py-2.5">
                <button type="button" onClick={openNewRow} className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground">
                  <Plus className="size-4" /> Thêm công việc
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
