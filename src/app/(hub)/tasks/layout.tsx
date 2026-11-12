import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { loadSnapshot } from "@/modules/tasks/service";
import type { TasksRole } from "@/modules/tasks/model";
import { TasksProvider } from "@/modules/tasks/components/tasks-provider";
import { TasksNav } from "@/modules/tasks/components/tasks-nav";

export const metadata: Metadata = { title: { default: "Công việc", template: "%s · Công việc" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TasksLayout({ children }: { children: React.ReactNode }) {
  const { user, role } = await requireToolPage("tasks", "/tasks");
  const snapshot = await loadSnapshot();
  return (
    <TasksProvider initial={snapshot} viewer={{ id: user.id, name: user.name, role: role as TasksRole }}>
      <TasksNav />
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8">{children}</main>
    </TasksProvider>
  );
}
