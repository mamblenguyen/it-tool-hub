import { requireToolPage } from "@/core/auth/session";
import { WordQuestApp } from "@/modules/word-quest/components/WordQuestApp";

export default async function WordQuestPage() {
  const { user } = await requireToolPage("word-quest", "/word-quest");
  // Toàn bộ gameplay chạy trên trình duyệt; server chỉ kiểm tra quyền và cho biết tài khoản (để tách bản lưu).
  return <WordQuestApp userId={user.id} playerName={user.name} />;
}
