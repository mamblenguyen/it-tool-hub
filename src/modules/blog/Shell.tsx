import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

/** Khung trang công khai của Tin tức. */
export function BlogShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo nhỏ, đã có kích thước cố định */}
            <img src="/icons/icon-192.png" alt="IT Tool Hub" width={32} height={32} className="size-8 rounded-lg" /> IT Tool Hub
          </Link>
          <nav className="ml-auto flex items-center gap-3 text-sm" aria-label="Chính">
            <Link href="/thu" className="text-muted-foreground hover:text-foreground">Thư mỗi ngày</Link>
            <Link href="/tin-tuc" className="text-muted-foreground hover:text-foreground">Tin tức</Link>
            <Link href="/donate" className="text-muted-foreground hover:text-foreground">Ủng hộ</Link>
            <ThemeToggle />
            <Button asChild size="sm" variant="outline"><Link href="/">Vào ứng dụng</Link></Button>
          </nav>
        </div>
      </header>
      {children}
      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl flex-wrap gap-4 px-4 py-6 text-sm text-muted-foreground">
          <Link href="/terms" className="underline">Điều khoản sử dụng</Link>
          <Link href="/privacy" className="underline">Chính sách dữ liệu</Link>
          <a href="/tin-tuc/rss.xml" className="underline">RSS</a>
        </div>
      </footer>
    </div>
  );
}
