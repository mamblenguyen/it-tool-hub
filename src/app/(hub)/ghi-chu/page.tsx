import { requireToolPage } from "@/core/auth/session";
import { getUserToolData } from "@/core/user-data";
import { NotesApp } from "@/modules/personal/NotesApp";

export default async function GhiChuPage() {
  const { user } = await requireToolPage("ghi-chu", "/ghi-chu");
  const saved = await getUserToolData(user.id, "ghi-chu", "notes");
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:px-8">
      <div>
        <h1 className="text-2xl font-bold">Ghi chú nhanh</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ghi trên điện thoại, mở trên máy tính. Ghim điều quan trọng lên đầu.</p>
      </div>
      <NotesApp userId={user.id} saved={saved} />
    </main>
  );
}
