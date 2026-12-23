import Link from "@/components/link";
import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { addLibraryLetters, addMissingLetters, deleteLetter, importLetters, saveLetter } from "@/modules/letters/actions";
import { letterIndexFor, excerpt } from "@/modules/letters/model";
import { LETTER_LIBRARY } from "@/modules/letters/library";
import { todayVN } from "@/modules/calculators/dates";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Badge, Input, Label, Textarea } from "@/components/ui/form";

export const metadata = { title: "Thư mỗi ngày" };
export const dynamic = "force-dynamic";

const LETTER_TARGET = LETTER_LIBRARY.length;

type Letter = { id: string; number: number; title: string; body: string; author: string; active: boolean };

function LetterFields({ l }: { l?: Letter }) {
  const id = l?.id ?? "new";
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor={`t-${id}`}>Tiêu đề (không bắt buộc)</Label><Input id={`t-${id}`} name="title" defaultValue={l?.title} maxLength={200} /></div>
        <div><Label htmlFor={`a-${id}`}>Người viết / nguồn (không bắt buộc)</Label><Input id={`a-${id}`} name="author" defaultValue={l?.author} maxLength={120} /></div>
      </div>
      <div><Label htmlFor={`b-${id}`}>Nội dung thư</Label><Textarea id={`b-${id}`} name="body" rows={l ? 8 : 6} defaultValue={l?.body} required /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={l?.active ?? true} /> Đang hiện (vào vòng thư mỗi ngày, xem được ở trang công khai)</label>
    </div>
  );
}

export default async function LettersPage() {
  await requireSuperAdminPage("/admin/letters");
  const letters = await db.letter.findMany({ orderBy: { number: "asc" } });
  const active = letters.filter((l) => l.active);
  const todayIdx = letterIndexFor(todayVN(), active.length);
  const today = todayIdx >= 0 ? active[todayIdx] : null;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Thư mỗi ngày</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Mỗi ngày Hub hiện một bức thư ở trang <Link href="/today" className="text-primary underline">Hôm nay</Link> và trang công khai <Link href="/thu" className="text-primary underline">/thu</Link>, để người xem gửi cho người khác đọc.
          Các thư lần lượt theo số thứ tự, hết vòng thì quay lại thư đầu. Đang có {active.length} thư hiện{letters.length > active.length ? `, ${letters.length - active.length} thư ẩn` : ""}.
        </p>
        {today && <p className="mt-2 rounded-md border bg-muted/40 p-3 text-sm">Thư hôm nay: <b>số {today.number}</b>{today.title ? ` · ${today.title}` : ""}</p>}
      </div>

      <p className="rounded-md border bg-muted/40 p-3 text-sm">
        Hub có sẵn <b>999 thư gốc</b> do chính Hub viết, tự nạp ở lần đầu, đủ gần ba năm không lặp lại. Bạn sửa, ẩn hoặc xóa từng thư được. <b>Về bản quyền:</b> khi tự thêm thư, chỉ nhập thư do bạn viết hoặc nội dung bạn đã được người giữ bản quyền cho phép; Hub không chứa nội dung của sách nào.
      </p>

      {letters.length > 0 && letters.length < LETTER_TARGET && (
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">Thêm các thư còn thiếu của Hub</h2>
          <p className="mt-1 text-sm text-muted-foreground">Danh sách đang có {letters.length} thư. Bấm để thêm các thư của Hub mà bạn chưa có (so theo tiêu đề), nối vào cuối. Thư đã có, kể cả thư bạn đã sửa, được giữ nguyên.</p>
          <div className="mt-3"><ConfirmButton variant="default" size="default" label="Thêm các thư còn thiếu" action={addMissingLetters} /></div>
        </section>
      )}

      {letters.length === 0 && (
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">Chưa có thư nào</h2>
          <p className="mt-1 text-sm text-muted-foreground">Bạn đã xóa hết thư. Có thể nhập thư của mình ở bên dưới, hoặc nạp lại 999 thư gốc của Hub.</p>
          <div className="mt-3"><ConfirmButton variant="default" size="default" label="Nạp lại 999 thư của Hub" action={addLibraryLetters} /></div>
        </section>
      )}

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="mb-3 font-semibold">Thêm một thư</h2>
        <ActionForm action={saveLetter.bind(null, null)} submitLabel="Thêm thư"><LetterFields /></ActionForm>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">Nhập nhiều thư một lần</h2>
        <p className="mb-3 mt-1 text-sm text-muted-foreground">Dán các thư vào ô dưới, mỗi thư cách nhau bằng một dòng chỉ có <code>---</code>. Dòng đầu của thư có thể là <code># Tiêu đề</code>, dòng cuối có thể là <code>— Tên người viết</code>. Thư được thêm vào cuối danh sách.</p>
        <ActionForm action={importLetters} submitLabel="Nhập thư" className="space-y-3">
          <Textarea name="text" rows={10} placeholder={"# Tiêu đề thư 1\nNội dung thư 1...\n— Người viết\n---\n# Tiêu đề thư 2\nNội dung thư 2..."} className="font-mono text-xs" required />
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="rights" className="mt-1" required /> Tôi xác nhận các thư này do tôi viết, hoặc tôi đã được người giữ bản quyền cho phép sử dụng.</label>
        </ActionForm>
      </section>

      {letters.length > 0 && (
        <section className="rounded-xl border bg-card shadow-xs">
          <h2 className="border-b p-4 font-semibold">Danh sách thư ({letters.length})</h2>
          <ul className="divide-y">
            {letters.map((l) => (
              <li key={l.id}>
                <details className="group p-4">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-sm">
                    <span className="w-12 font-mono text-muted-foreground">#{l.number}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{l.title || excerpt(l.body, 60)}</span>
                    {today?.id === l.id && <Badge tone="green">Hôm nay</Badge>}
                    {!l.active && <Badge tone="muted">Ẩn</Badge>}
                  </summary>
                  <div className="mt-3 space-y-3">
                    <ActionForm action={saveLetter.bind(null, l.id)} resetOnSuccess={false} submitLabel="Lưu thư"><LetterFields l={l} /></ActionForm>
                    <ConfirmButton variant="destructive" label="Xóa thư" confirm={`Xóa thư số ${l.number}?`} action={deleteLetter.bind(null, l.id)} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
