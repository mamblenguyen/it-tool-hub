import { requireToolPage } from "@/core/auth/session";
import { getUserToolData } from "@/core/user-data";
import { HabitsApp } from "@/modules/personal/HabitsApp";

export default async function ThoiQuenPage() {
  const { user } = await requireToolPage("thoi-quen", "/thoi-quen");
  const saved = await getUserToolData(user.id, "thoi-quen", "habits");
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Theo dõi thói quen</h1>
        <p className="mt-1 text-sm text-muted-foreground">Đánh dấu mỗi ngày, xem chuỗi ngày liên tiếp.</p>
      </div>
      <HabitsApp userId={user.id} saved={saved} />
    </main>
  );
}
