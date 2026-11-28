import { after } from "next/server";
import { requireUser } from "@/core/auth/session";
import { collectIfDue } from "@/modules/news/collector";
import { loadNews } from "@/modules/news/service";
import { NewsBoard } from "@/modules/news/components/news-board";

// cho phép chạy thu thập (nút "Cập nhật ngay" và việc bù tự động) tối đa 60 giây
export const maxDuration = 60;

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const [{ date }, user] = await Promise.all([searchParams, requireUser()]);
  const view = await loadNews(date, user);
  // Cron của Vercel (gói miễn phí) có thể trễ hoặc lỡ: người đầu tiên mở trang sau 7h sẽ kích hoạt thu thập bù ở nền
  if (view.autoDue) {
    after(() => collectIfDue().then(() => undefined, () => undefined));
  }
  return (
    <main className="mx-auto max-w-5xl px-4 py-4 md:px-8">
      <NewsBoard view={view} />
    </main>
  );
}
