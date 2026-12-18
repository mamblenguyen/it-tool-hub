import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/core/auth/session";
import { Landing } from "@/modules/marketing/Landing";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "IT Tool Hub" },
  description: "Lịch âm, nhắc việc, sổ thu chi, chụp giấy tờ thành PDF, quản lý công việc trong một ứng dụng.",
};

export default async function HubHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await getCurrentUser();
  // Người chưa đăng nhập thấy trang giới thiệu và bảng giá thay vì bị đẩy sang /login.
  if (!user) return <Landing />;
  // Khách chưa có gói còn hạn không có tool nào để hiện: đưa tới trang thanh toán.
  if (user.isCustomer && Object.keys(user.tools).length === 0) redirect("/billing");
  // Trang đầu tiên khi mở Hub là "Hôm nay". Chỉ khi vừa bị từ chối quyền thì mới sang bảng điều khiển để hiện lời báo.
  const { denied } = await searchParams;
  if (denied && !user.isCustomer) redirect(`/dashboard?denied=${encodeURIComponent(denied)}`);
  redirect("/today");
}
