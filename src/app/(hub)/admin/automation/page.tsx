import { requireSuperAdminPage } from "@/core/auth/session";
import { automationSettings } from "@/core/automation";
import { saveGeminiImage, saveGeminiModel } from "@/modules/blog/actions";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Label } from "@/components/ui/form";
import { KeyButton } from "./KeyButton";

export const metadata = { title: "Tự động hóa (n8n)" };

const card = "rounded-xl border bg-card p-5 shadow-xs";
const link = "text-primary underline";

/** Quá 25 giờ không có bản sao mới (lịch là 12 giờ một lần). */
const isStale = (last: Date | null) => !last || Date.now() - last.getTime() > 25 * 3_600_000;

export default async function AutomationPage() {
  await requireSuperAdminPage("/admin/automation");
  const s = await automationSettings();
  const last = s.lastBackupAt ? new Date(s.lastBackupAt) : null;
  const stale = isStale(last);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Tự động hóa (n8n)</h1>
        <p className="mt-1 text-sm text-muted-foreground">n8n gọi Hub qua mạng nội bộ Docker tại <code>http://172.18.0.1:3000</code>.</p>
      </div>

      <p role="status" className={`rounded-md border p-3 text-sm ${stale ? "border-destructive/40 bg-destructive/10" : "border-emerald-500/40 bg-emerald-500/10"}`}>
        {last
          ? `Sao lưu lên Drive gần nhất: ${last.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} (${s.lastBackupName}).${stale ? " Đã quá 1 ngày, kiểm tra workflow trong n8n." : ""}`
          : "Chưa có bản sao nào được tải lên Google Drive."}
      </p>

      <section className={card}>
        <h2 className="font-semibold">1. Khóa API cho n8n</h2>
        <p className="mb-3 mt-1 text-sm text-muted-foreground">Trong n8n: Credentials → Add → <b>Header Auth</b>, đặt tên <b>Hub API</b>, Name = <code>Authorization</code>, Value = dòng bắt đầu bằng <code>Bearer</code>.</p>
        <KeyButton exists={!!s.keyHash} />
      </section>

      <section className={card}>
        <h2 className="font-semibold">2. Credential Gemini</h2>
        <p className="mt-1 text-sm text-muted-foreground">Thêm một <b>Header Auth</b> nữa, tên <b>Gemini API</b>, Name = <code>x-goog-api-key</code>, Value = API key Gemini của bạn (lấy ở Google AI Studio).</p>
        <ActionForm action={saveGeminiModel} resetOnSuccess={false} submitLabel="Lưu" className="mt-3 flex flex-wrap items-end gap-3 [&>button]:mt-0">
          <div><Label htmlFor="model">Mô hình Gemini</Label><Input id="model" name="model" defaultValue={s.model} className="w-64" /></div>
        </ActionForm>
      </section>

      <section className={card}>
        <h2 className="font-semibold">3. Ảnh bìa do AI tạo</h2>
        <p className="mt-1 text-sm text-muted-foreground">Hub tự gọi Gemini tạo ảnh nền cho mỗi bài, rồi ghép ảnh chụp màn hình thật của công cụ và tiêu đề lên trên. Không có khóa hoặc Gemini lỗi thì dùng hình vẽ sẵn, bài vẫn đăng bình thường. Tạo ảnh thường cần bật thanh toán cho API Gemini.</p>
        <ActionForm action={saveGeminiImage} resetOnSuccess={false} submitLabel="Lưu" className="mt-3 flex flex-wrap items-end gap-3 [&>button]:mt-0">
          <div><Label htmlFor="imageKey">Khóa API Gemini {s.imageKey ? "(đã lưu, để trống để giữ)" : "(chưa có)"}</Label><Input id="imageKey" name="imageKey" type="password" autoComplete="off" className="w-80" /></div>
          <div><Label htmlFor="imageModel">Mô hình tạo ảnh</Label><Input id="imageModel" name="imageModel" defaultValue={s.imageModel} className="w-64" /></div>
        </ActionForm>
      </section>

      <section className={card}>
        <h2 className="font-semibold">4. Tải file và nhập vào n8n</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li><a className={link} href="/api/admin/n8n/sao-luu.json">sao-luu.json</a>: sao lưu database lên Google Drive mỗi 12 giờ. Cần credential Google Drive; dán link thư mục vào nút “Tải lên Google Drive”.</li>
          <li><a className={link} href="/api/admin/n8n/viet-bai.json">viet-bai.json</a>: đọc Google Sheet, Gemini viết bài, đăng sau khi duyệt. Cần credential Google Sheets; dán link sheet vào ba nút Google Sheets.</li>
          <li><a className={link} href="/templates/lich-dang-bai.xlsx">lich-dang-bai.xlsx</a>: file mẫu, tải lên Google Drive rồi mở bằng Google Sheets (File → Lưu thành Google Trang tính).</li>
        </ul>
        <p className="mt-3 text-sm text-muted-foreground">Trong n8n: Workflows → Add → menu ⋯ → Import from File. Chọn credential cho từng nút, bấm “Execute workflow” để chạy thử, rồi bật Active.</p>
        <p className="mt-2 text-sm text-destructive">Bản sao database chứa mật khẩu đã băm và khóa dịch vụ: để thư mục Drive ở chế độ riêng tư.</p>
      </section>
    </div>
  );
}
