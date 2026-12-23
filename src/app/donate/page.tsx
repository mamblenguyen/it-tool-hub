import type { Metadata } from "next";
import Link from "@/components/link";
import { Heart } from "lucide-react";
import { getCurrentUser } from "@/core/auth/session";
import { getBillingSettings } from "@/core/billing";
import { qrImageUrl } from "@/modules/qr-pay/banks";
import { DonateCard } from "@/modules/donate/DonateCard";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: "Ủng hộ", description: "IT Tool Hub dùng miễn phí. Nếu thấy hữu ích, bạn có thể ủng hộ để duy trì máy chủ." };
export const dynamic = "force-dynamic";

export default async function DonatePage() {
  const [s, user] = await Promise.all([getBillingSettings(), getCurrentUser()]);
  const ready = !!qrImageUrl(s.BANK_ID, s.BANK_ACCOUNT);

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <div className="flex justify-end gap-2">
        <ThemeToggle />
        <Button asChild variant="outline"><Link href={user ? "/" : "/login"}>{user ? "Vào Hub" : "Đăng nhập"}</Link></Button>
      </div>
      <header className="mb-6 mt-4 text-center">
        <Heart aria-hidden className="mx-auto size-10 fill-rose-500 text-rose-500" />
        <h1 className="mt-3 text-3xl font-bold">Ủng hộ IT Tool Hub</h1>
        <p className="mt-2 text-muted-foreground">Mọi công cụ đều miễn phí. Nếu thấy có ích, bạn có thể gửi một ly cà phê để duy trì máy chủ. Không ủng hộ vẫn dùng đầy đủ.</p>
      </header>
      {ready ? (
        <DonateCard bank={s.BANK_ID} account={s.BANK_ACCOUNT} name={s.BANK_ACCOUNT_NAME} />
      ) : (
        <p className="rounded-xl border bg-card p-5 text-center text-sm text-muted-foreground">
          Chưa có tài khoản nhận ủng hộ. {user?.systemRole === "SUPER_ADMIN" && <Link href="/admin/payment" className="text-primary underline">Nhập số tài khoản</Link>}
        </p>
      )}
      {s.CONTACT && <p className="mt-4 text-center text-sm text-muted-foreground">Liên hệ, góp ý: {s.CONTACT}</p>}
      <p className="mt-6 text-center text-sm text-muted-foreground">Cảm ơn bạn đã dùng Hub.</p>
    </main>
  );
}
