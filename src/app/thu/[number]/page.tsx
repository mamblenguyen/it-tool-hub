import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { letterByNumber } from "@/modules/letters/service";
import { excerpt } from "@/modules/letters/model";
import { ShareButtons } from "@/modules/letters/ShareButtons";
import { BlogShell } from "@/modules/blog/Shell";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ number: string }> };
const parse = (v: string) => (/^\d{1,5}$/.test(v) ? Number(v) : NaN);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = parse((await params).number);
  const letter = Number.isNaN(n) ? null : await letterByNumber(n);
  if (!letter) return { title: "Không tìm thấy thư", robots: { index: false } };
  const title = letter.title || `Thư số ${letter.number}`;
  const description = excerpt(letter.body);
  return { title, description, alternates: { canonical: `/thu/${letter.number}` }, openGraph: { title, description, url: `/thu/${letter.number}`, type: "article", locale: "vi_VN" } };
}

export default async function LetterPage({ params }: Props) {
  const n = parse((await params).number);
  const letter = Number.isNaN(n) ? null : await letterByNumber(n);
  if (!letter) notFound();
  const title = letter.title || `Thư số ${letter.number}`;
  return (
    <BlogShell>
      <main className="mx-auto max-w-2xl px-4 py-10">
        <Link href="/thu" className="text-sm text-primary">← Thư hôm nay</Link>
        <article className="mt-4 rounded-xl border bg-card p-6 shadow-xs">
          <p className="text-sm text-muted-foreground">Thư số {letter.number}</p>
          <h1 className="mt-2 text-2xl font-bold">{title}</h1>
          <div className="mt-3 whitespace-pre-line leading-relaxed">{letter.body}</div>
          {letter.author && <p className="mt-3 text-sm text-muted-foreground">— {letter.author}</p>}
          <div className="mt-5 border-t pt-4"><ShareButtons path={`/thu/${letter.number}`} title={title} text={excerpt(letter.body, 280)} /></div>
        </article>
      </main>
    </BlogShell>
  );
}
