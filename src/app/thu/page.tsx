import type { Metadata } from "next";
import Link from "@/components/link";
import { letterOfDay, recentLetters } from "@/modules/letters/service";
import { todayVN } from "@/modules/calculators/dates";
import { excerpt } from "@/modules/letters/model";
import { ShareButtons } from "@/modules/letters/ShareButtons";
import { BlogShell } from "@/modules/blog/Shell";

export const dynamic = "force-dynamic";

const viDate = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;

export async function generateMetadata(): Promise<Metadata> {
  const letter = await letterOfDay();
  const title = letter ? `Thư hôm nay: ${letter.title || `Thư số ${letter.number}`}` : "Thư mỗi ngày";
  const description = letter ? excerpt(letter.body) : "Mỗi ngày một bức thư để đọc và gửi cho người thân, bạn bè.";
  return { title, description, alternates: { canonical: "/thu" }, openGraph: { title, description, url: "/thu", type: "website", locale: "vi_VN" } };
}

export default async function TodayLetterPage() {
  const [letter, recent] = await Promise.all([letterOfDay(), recentLetters()]);
  return (
    <BlogShell>
      <main className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-3xl font-bold">Thư mỗi ngày</h1>
        <p className="mt-2 text-muted-foreground">Mỗi ngày một bức thư. Đọc xong, hãy gửi cho một người bạn nghĩ tới.</p>
        {letter ? (
          <article className="mt-8 rounded-xl border bg-card p-6 shadow-xs">
            <p className="text-sm text-muted-foreground">Hôm nay, {viDate(todayVN())} · Thư số {letter.number}</p>
            {letter.title && <h2 className="mt-2 text-xl font-semibold">{letter.title}</h2>}
            <div className="mt-3 whitespace-pre-line leading-relaxed">{letter.body}</div>
            {letter.author && <p className="mt-3 text-sm text-muted-foreground">— {letter.author}</p>}
            <div className="mt-5 border-t pt-4"><ShareButtons path={`/thu/${letter.number}`} title={letter.title || `Thư số ${letter.number}`} text={excerpt(letter.body, 280)} /></div>
          </article>
        ) : (
          <p className="mt-8 rounded-xl border bg-card p-6 text-muted-foreground">Chưa có thư nào.</p>
        )}
        {recent.length > 0 && (
          <section className="mt-10">
            <h2 className="text-lg font-semibold">Thư những ngày trước</h2>
            <ul className="mt-3 divide-y rounded-xl border bg-card">
              {recent.map(({ day, letter: l }) => (
                <li key={l.number}>
                  <Link href={`/thu/${l.number}`} className="block p-4 hover:bg-muted">
                    <span className="text-xs text-muted-foreground">{viDate(day)} · Thư số {l.number}</span>
                    <span className="mt-0.5 block font-medium">{l.title || `Thư số ${l.number}`}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">{excerpt(l.body, 110)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </BlogShell>
  );
}
