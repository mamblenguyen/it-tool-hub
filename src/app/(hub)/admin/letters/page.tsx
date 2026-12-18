import Link from "next/link";
import { db } from "@/core/db";
import { requireSuperAdminPage } from "@/core/auth/session";
import { addSampleLetters, deleteLetter, importLetters, saveLetter } from "@/modules/letters/actions";
import { letterIndexFor, excerpt } from "@/modules/letters/model";
import { todayVN } from "@/modules/calculators/dates";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Badge, Input, Label, Textarea } from "@/components/ui/form";

export const metadata = { title: "Thư mỗi ngày" };
export const dynamic = "force-dynamic";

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

      <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
        <b>Về bản quyền:</b> Hub không có sẵn nội dung của sách nào. Chỉ nhập những bức thư do chính bạn viết, hoặc nội dung bạn đã được tác giả / nhà xuất bản cho phép sử dụng. Sách còn trong thời hạn bản quyền thì cần có sự cho phép bằng văn bản trước khi đăng.
      </p>

      {letters.length === 0 && (
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">Chưa có thư nào</h2>
          <p className="mt-1 text-sm text-muted-foreground">Bạn có thể nhập thư của mình ở bên dưới, hoặc nạp thử 30 thư mẫu do IT Tool Hub tự viết (đủ cho một tháng) để xem Hub hoạt động ra sao. Thư mẫu sửa, xóa được như thư thường.</p>
          <div className="mt-3"><ConfirmButton variant="default" size="default" label="Nạp 30 thư mẫu" action={addSampleLetters} /></div>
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
