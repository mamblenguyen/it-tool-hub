import { requireSuperAdminPage } from "@/core/auth/session";
import { saveBillingSettings } from "@/core/actions/billing";
import { getBillingSettings, vietQrUrl } from "@/core/billing";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Label, Textarea } from "@/components/ui/form";

export const metadata = { title: "Thanh toán & đăng ký" };

export default async function PaymentPage() {
  await requireSuperAdminPage("/admin/payment");
  const s = await getBillingSettings();
  const preview = vietQrUrl(s, 10_000, "THUQR");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Thanh toán & đăng ký</h1>
        <p className="mt-1 text-sm text-muted-foreground">Tài khoản nhận chuyển khoản của bạn. Mã QR được tạo qua img.vietqr.io với số tiền và mã đơn điền sẵn.</p>
      </div>
      <section className="grid gap-6 rounded-xl border bg-card p-5 shadow-xs lg:grid-cols-[1fr_auto]">
        <ActionForm action={saveBillingSettings} resetOnSuccess={false} submitLabel="Lưu">
          <div className="grid gap-3 md:grid-cols-2">
            <div><Label htmlFor="BANK_ID">Mã ngân hàng (VCB, MB, ACB, TCB...)</Label><Input id="BANK_ID" name="BANK_ID" defaultValue={s.BANK_ID} /></div>
            <div><Label htmlFor="BANK_ACCOUNT">Số tài khoản</Label><Input id="BANK_ACCOUNT" name="BANK_ACCOUNT" defaultValue={s.BANK_ACCOUNT} /></div>
            <div className="md:col-span-2"><Label htmlFor="BANK_ACCOUNT_NAME">Tên chủ tài khoản</Label><Input id="BANK_ACCOUNT_NAME" name="BANK_ACCOUNT_NAME" defaultValue={s.BANK_ACCOUNT_NAME} /></div>
            <div className="md:col-span-2"><Label htmlFor="CONTACT">Thông tin liên hệ hỗ trợ (hiện cho khách)</Label><Textarea id="CONTACT" name="CONTACT" rows={2} defaultValue={s.CONTACT} placeholder="Zalo / điện thoại / email" /></div>
          </div>
          <div className="mt-3 max-w-xs">
            <Label htmlFor="TRIAL_DAYS">Số ngày dùng thử gói trả phí (0 = tắt)</Label>
            <Input id="TRIAL_DAYS" name="TRIAL_DAYS" type="number" min={0} max={90} defaultValue={s.TRIAL_DAYS} />
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm">
            <input type="checkbox" name="SIGNUP_ENABLED" defaultChecked={s.SIGNUP_ENABLED === "true"} /> Mở đăng ký công khai tại /pricing
          </label>
        </ActionForm>
        {preview && (
          <figure className="text-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh QR từ dịch vụ VietQR */}
            <img src={preview} alt="Mã QR thử" width={220} className="mx-auto rounded-lg border bg-white" />
            <figcaption className="mt-2 text-xs text-muted-foreground">Quét thử bằng app ngân hàng, kiểm tra đúng tên chủ tài khoản.</figcaption>
          </figure>
        )}
      </section>
    </div>
  );
}
