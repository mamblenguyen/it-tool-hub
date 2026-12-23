import { requireToolPage } from "@/core/auth/session";
import { getUserToolData } from "@/core/user-data";
import { ContactsApp } from "@/modules/personal/ContactsApp";

export default async function SoDiaChiPage() {
  const { user } = await requireToolPage("so-dia-chi", "/so-dia-chi");
  const saved = await getUserToolData(user.id, "so-dia-chi", "book");
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Sổ địa chỉ quan trọng</h1>
        <p className="mt-1 text-sm text-muted-foreground">Số khẩn cấp, điện nước, công an phường, thợ quen: bấm là gọi. Lưu theo tài khoản của bạn.</p>
      </div>
      <ContactsApp userId={user.id} saved={saved} />
    </main>
  );
}
