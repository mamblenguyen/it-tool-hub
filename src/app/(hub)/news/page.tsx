import { requireUser } from "@/core/auth/session";
import { loadNews } from "@/modules/news/service";
import { NewsBoard } from "@/modules/news/components/news-board";

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const [{ date }, user] = await Promise.all([searchParams, requireUser()]);
  const view = await loadNews(date, user);
  return (
    <main className="mx-auto max-w-5xl px-4 py-4 md:px-8">
      <NewsBoard view={view} />
    </main>
  );
}
