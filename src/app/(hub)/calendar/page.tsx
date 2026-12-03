import { requireToolPage } from "@/core/auth/session";
import { CalendarLoader } from "@/modules/calendar/CalendarLoader";

export default async function CalendarPage() {
  await requireToolPage("calendar", "/calendar");
  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-semibold">Lịch &amp; Nhắc việc</h1>
        <p className="text-sm text-muted-foreground">
          Lịch dương – âm Việt Nam, ghi chú theo ngày và thông báo nhắc giờ. Ghi chú lưu trên trình duyệt này. Muốn có lịch ngay trên màn hình desktop, dùng app Electron trong thư mục <code>desktop/</code> (mở <code>/calendar-widget</code>).
        </p>
      </div>
      <CalendarLoader variant="hub" />
    </div>
  );
}
