import { requireToolPage } from "@/core/auth/session";
import { getUserToolData } from "@/core/user-data";
import { FlashcardsApp } from "@/modules/flashcards/FlashcardsApp";

export default async function FlashcardsPage() {
  const { user } = await requireToolPage("flashcards", "/flashcards");
  const saved = await getUserToolData(user.id, "flashcards", "library");
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Thẻ ghi nhớ</h1>
        <p className="mt-1 text-sm text-muted-foreground">Tạo bộ thẻ, ôn mỗi ngày. Thẻ đã nhớ sẽ lâu hơn mới hỏi lại. Lưu theo tài khoản của bạn.</p>
      </div>
      <FlashcardsApp userId={user.id} saved={saved} />
    </main>
  );
}
