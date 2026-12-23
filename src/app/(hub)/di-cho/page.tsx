import { requireToolPage } from "@/core/auth/session";
import { getUserToolData } from "@/core/user-data";
import { ShoppingApp } from "@/modules/personal/ShoppingApp";

export default async function DiChoPage() {
  const { user } = await requireToolPage("di-cho", "/di-cho");
  const saved = await getUserToolData(user.id, "di-cho", "list");
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Đi chợ & Hôm nay ăn gì</h1>
        <p className="mt-1 text-sm text-muted-foreground">Gợi ý món ăn, đưa nguyên liệu vào danh sách, tích khi đã mua.</p>
      </div>
      <ShoppingApp userId={user.id} saved={saved} />
    </main>
  );
}
