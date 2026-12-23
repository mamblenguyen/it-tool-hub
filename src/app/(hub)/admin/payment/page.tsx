import Link from "@/components/link";
import { requireSuperAdminPage } from "@/core/auth/session";
import { saveBillingSettings } from "@/core/actions/billing";
import { getBillingSettings } from "@/core/billing";
import { qrImageUrl } from "@/modules/qr-pay/banks";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Label, Textarea } from "@/components/ui/form";

export const metadata = { title: "Ủng hộ & đăng ký" };

export default async function PaymentPage() {
  await requireSuperAdminPage("/admin/payment");
  const s = await getBillingSettings();
  const preview = qrImageUrl(s.BANK_ID, s.BANK_ACCOUNT, { name: s.BANK_ACCOUNT_NAME });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Ủng hộ & đăng ký</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tài khoản hiện ở trang <Link href="/donate" className="text-primary underline">Ủng hộ</Link> (ai cũng xem được), và việc cho người ngoài tự đăng ký.
        </p>
      </div>
      <section className="grid gap-6 rounded-xl border bg-card p-5 shadow-xs lg:grid-cols-[1fr_auto]">
        <ActionForm action={saveBillingSettings} resetOnSuccess={false} submitLabel="Lưu">
          <div className="grid gap-3 md:grid-cols-2">
            <div><Label htmlFor="BANK_ID">Mã ngân hàng (VCB, MB, ACB, TCB...)</Label><Input id="BANK_ID" name="BANK_ID" defaultValue={s.BANK_ID} /></div>
            <div><Label htmlFor="BANK_ACCOUNT">Số tài khoản</Label><Input id="BANK_ACCOUNT" name="BANK_ACCOUNT" defaultValue={s.BANK_ACCOUNT} /></div>
            <div className="md:col-span-2"><Label htmlFor="BANK_ACCOUNT_NAME">Tên chủ tài khoản</Label><Input id="BANK_ACCOUNT_NAME" name="BANK_ACCOUNT_NAME" defaultValue={s.BANK_ACCOUNT_NAME} /></div>
            <div className="md:col-span-2"><Label htmlFor="CONTACT">Thông tin liên hệ (hiện công khai)</Label><Textarea id="CONTACT" name="CONTACT" rows={2} defaultValue={s.CONTACT} placeholder="Zalo / điện thoại / email" /></div>
          </div>
          <div className="mt-3 max-w-xs">
            <Label htmlFor="AI_PER_DAY">Số ảnh AI mỗi ngày cho một người đăng ký (0 = tắt)</Label>
            <Input id="AI_PER_DAY" name="AI_PER_DAY" type="number" min={0} max={9999} defaultValue={s.AI_PER_DAY} />
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm">
            <input type="checkbox" name="SIGNUP_ENABLED" defaultChecked={s.SIGNUP_ENABLED === "true"} /> Cho phép tự đăng ký tại /register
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
