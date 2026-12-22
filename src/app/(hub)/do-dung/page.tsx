import { requireToolPage, toolRole } from "@/core/auth/session";
import { getUserToolData } from "@/core/user-data";
import { DoDungApp } from "@/modules/do-dung/DoDungApp";

export default async function DoDungPage() {
  const { user } = await requireToolPage("do-dung", "/do-dung");
  const saved = await getUserToolData(user.id, "do-dung", "book");
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Xe &amp; đồ dùng</h1>
        <p className="mt-1 text-sm text-muted-foreground">Nhớ hạn đăng kiểm, bảo hiểm; ghi sổ bảo dưỡng và bảo hành. Lưu theo tài khoản của bạn.</p>
      </div>
      <DoDungApp userId={user.id} saved={saved} canRemind={!!toolRole(user, "reminders")} />
    </main>
  );
}
