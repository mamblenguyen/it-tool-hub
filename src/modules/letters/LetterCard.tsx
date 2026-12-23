import Link from "@/components/link";
import { Mail } from "lucide-react";
import { todayVN } from "@/modules/calculators/dates";
import { letterOfDay } from "./service";
import { ShareButtons } from "./ShareButtons";

const viDate = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;

/** Thư của hôm nay, hiện ở trang Hôm nay. Chưa có thư nào thì chỉ nhắc quản trị viên. */
export async function LetterCard({ isAdmin }: { isAdmin: boolean }) {
  const letter = await letterOfDay();
  if (!letter) {
    return isAdmin ? (
      <section className="rounded-xl border border-dashed bg-card p-5 text-sm text-muted-foreground">
        <p className="flex items-center gap-2 font-medium text-foreground"><Mail className="size-4" /> Thư mỗi ngày</p>
        <p className="mt-1">Chưa có thư nào để hiện. <Link href="/admin/letters" className="text-primary underline">Thêm thư ở đây</Link>.</p>
      </section>
    ) : null;
  }
  return (
    <section className="rounded-xl border bg-card p-5 shadow-xs" aria-labelledby="letter-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><Mail className="size-4" /> Thư hôm nay · {viDate(todayVN())} · Thư số {letter.number}</p>
        <Link href="/thu" className="text-sm text-primary">Trang công khai</Link>
      </div>
      {letter.title && <h2 id="letter-title" className="mt-2 text-lg font-semibold">{letter.title}</h2>}
      <div className="mt-2 whitespace-pre-line text-sm leading-relaxed">{letter.body}</div>
      {letter.author && <p className="mt-2 text-sm text-muted-foreground">— {letter.author}</p>}
      <div className="mt-4 border-t pt-3">
        <ShareButtons path={`/thu/${letter.number}`} title={letter.title || `Thư số ${letter.number}`} text={letter.body.length > 280 ? `${letter.body.slice(0, 277)}...` : letter.body} />
      </div>
    </section>
  );
}
