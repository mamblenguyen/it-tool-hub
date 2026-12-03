import type { Metadata } from "next";
import { CalendarLoader } from "@/modules/calendar/CalendarLoader";

/**
 * Lịch dạng widget cho app desktop (Electron, thư mục desktop/): công khai, nền trong suốt, không có thanh điều hướng của hub.
 * Không cần đăng nhập vì không chứa dữ liệu riêng — ghi chú nằm trong localStorage của chính app desktop.
 */
export const metadata: Metadata = { title: "Lịch desktop", robots: { index: false } };

export default function CalendarWidgetPage() {
  return (
    <>
      {/* html/body của hub có nền đặc; widget cần trong suốt ngay từ lần vẽ đầu để không nháy khung đen/trắng */}
      <style>{"html,body{background:transparent!important}"}</style>
      <CalendarLoader variant="widget" />
    </>
  );
}
