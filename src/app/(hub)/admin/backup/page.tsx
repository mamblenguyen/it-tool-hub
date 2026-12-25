import { headers } from "next/headers";
import { requireSuperAdminPage } from "@/core/auth/session";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";
import { backupNow, disconnectDrive, saveBackupSettings } from "@/modules/backup/actions";
import { FOLDER_NAME, KEEP_DAYS } from "@/modules/backup/drive";
import { CALLBACK_PATH, requestOrigin } from "@/modules/backup/origin";
import { backupConfig } from "@/modules/backup/service";

export const metadata = { title: "Sao lưu" };
// nút "Sao lưu ngay" chạy trong hàm của trang này
export const maxDuration = 60;

const ERRORS: Record<string, string> = {
  config: "Hãy lưu Client ID và Client secret trước.",
  state: "Phiên kết nối đã hết hạn, hãy bấm kết nối lại.",
  denied: "Bạn đã không cấp quyền cho ứng dụng.",
  token: "Google không trả về quyền truy cập. Kiểm tra Client secret và URI chuyển hướng rồi thử lại.",
};

const when = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default async function BackupPage({ searchParams }: { searchParams: Promise<{ error?: string; connected?: string }> }) {
  await requireSuperAdminPage("/admin/backup");
  const [c, q, h] = await Promise.all([backupConfig(), searchParams, headers()]);
  const redirectUri = requestOrigin(h) + CALLBACK_PATH;
  const connected = !!c.refreshToken;
  const ready = connected && !!c.passphrase && !!c.clientSecret;
  const [errorAt, errorText] = c.lastError.split("|");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Sao lưu lên Google Drive</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Mỗi đêm khoảng 2 giờ, toàn bộ dữ liệu được mã hóa rồi tải lên thư mục <b>{FOLDER_NAME}</b> trong Drive của bạn. Giữ {KEEP_DAYS} ngày.
        </p>
      </div>

      {q.error && ERRORS[q.error] && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{ERRORS[q.error]}</p>}
      {q.connected && connected && <p role="status" className="rounded-md border border-emerald-600/40 bg-emerald-600/10 p-3 text-sm">Đã kết nối Google Drive.</p>}

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">Trạng thái</h2>
        <p className="mt-2 text-sm">
          {c.lastAt ? <>Lần gần nhất: <b>{when(c.lastAt)}</b> — {c.lastName} ({Math.max(1, Math.round(c.lastSize / 1024))} KB)</> : "Chưa có bản sao lưu nào."}
        </p>
        {errorText && <p className="mt-2 text-sm text-destructive">Lỗi lúc {when(errorAt)}: {errorText}</p>}
        {ready && c.stale && <p className="mt-2 text-sm text-destructive">Đã quá 36 giờ chưa có bản sao lưu mới.</p>}
        {ready && <div className="mt-3"><ConfirmButton action={backupNow} label="Sao lưu ngay" variant="default" size="default" /></div>}
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">1. Tạo ứng dụng Google (làm một lần)</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
          <li>Mở <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer" className="text-primary underline">Google Cloud Console</a>, tạo một project.</li>
          <li>APIs &amp; Services → Library → bật <b>Google Drive API</b>.</li>
          <li>OAuth consent screen → External → điền tên và email → <b>Publish app</b> (nếu không, kết nối hết hạn sau 7 ngày).</li>
          <li>Credentials → Create credentials → OAuth client ID → loại <b>Web application</b>.</li>
          <li>Ở mục <b>Authorized redirect URIs</b>, thêm đúng địa chỉ này:<br /><code className="mt-1 inline-block break-all rounded bg-muted px-2 py-1">{redirectUri}</code></li>
        </ol>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">2. Nhập thông tin</h2>
        <ActionForm action={saveBackupSettings} resetOnSuccess={false} submitLabel="Lưu" className="mt-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div><Label htmlFor="clientId">Client ID</Label><Input id="clientId" name="clientId" defaultValue={c.clientId} autoComplete="off" required /></div>
            <div><Label htmlFor="clientSecret">Client secret</Label><Input id="clientSecret" name="clientSecret" type="password" autoComplete="new-password" placeholder={c.clientSecret ? "Đã lưu — để trống để giữ" : ""} /></div>
            <div><Label htmlFor="passphrase">Mật khẩu mã hóa (từ 12 ký tự)</Label><Input id="passphrase" name="passphrase" type="password" autoComplete="new-password" placeholder={c.passphrase ? "Đã lưu — để trống để giữ" : ""} /></div>
            <div><Label htmlFor="passphrase2">Nhập lại mật khẩu mã hóa</Label><Input id="passphrase2" name="passphrase2" type="password" autoComplete="new-password" /></div>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Ghi mật khẩu mã hóa ra nơi an toàn: khôi phục bắt buộc phải có nó. Đổi mật khẩu thì các bản cũ vẫn mở bằng mật khẩu cũ.</p>
        </ActionForm>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">3. Kết nối Google Drive</h2>
        <p className="mt-2 text-sm">{connected ? "Đang kết nối. Ứng dụng chỉ thấy được file do chính nó tạo." : "Chưa kết nối."}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {c.clientId && c.clientSecret ? (
            // điều hướng cả trang sang Google, không dùng Link
            <a href="/api/admin/backup/connect"><Button type="button" variant={connected ? "outline" : "default"}>{connected ? "Kết nối lại" : "Kết nối Google Drive"}</Button></a>
          ) : (
            <span className="text-sm text-muted-foreground">Lưu thông tin ở bước 2 trước.</span>
          )}
          {connected && <ConfirmButton action={disconnectDrive} label="Ngắt kết nối" confirm="Ngắt kết nối Google Drive? Sao lưu tự động sẽ dừng." />}
        </div>
      </section>
    </div>
  );
}
