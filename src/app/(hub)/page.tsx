import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePageUser } from "@/core/auth/session";
import { getTool } from "@/core/tools/registry";
import { configString, getToolConfig } from "@/core/tool-settings";
import { loadDashboard } from "@/modules/dashboard/service";
import { HackerDashboard } from "@/modules/dashboard/components/dashboard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "IT Tool Hub" } };

export default async function HubHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requirePageUser("/");
  // Khách chưa có gói còn hạn không có tool nào để hiện: đưa tới trang thanh toán.
  if (user.isCustomer && Object.keys(user.tools).length === 0) redirect("/billing");
  // Khách mở ứng dụng là vào thẳng trang "Hôm nay"; bảng điều khiển kiểu kỹ thuật dành cho nội bộ.
  if (user.isCustomer) redirect("/today");
  const { denied } = await searchParams;
  const deniedName = denied === "admin" ? "Quản trị Hub" : denied ? getTool(denied)?.name : undefined;
  // Trang mở ra khi bấm thẻ Công việc (cài đặt TASKS_DEFAULT_VIEW); mục "Tổng quan" trong menu vẫn là /tasks.
  const tasksView = user.tools.tasks ? configString(await getToolConfig("tasks"), "TASKS_DEFAULT_VIEW") : "overview";
  const hrefs: Partial<Record<string, string>> = { tasks: tasksView === "overview" ? "/tasks" : `/tasks/${tasksView}` };
  const data = await loadDashboard(user);
  return <HackerDashboard user={user} data={data} hrefs={hrefs} denied={deniedName} />;
}
