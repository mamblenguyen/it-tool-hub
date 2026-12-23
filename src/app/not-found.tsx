import Link from "@/components/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <p className="font-mono text-sm text-muted-foreground">404</p>
        <h1 className="mt-2 text-3xl font-bold">Không tìm thấy trang</h1>
        <p className="mt-2 text-muted-foreground">Trang bạn tìm có thể đã bị di chuyển, lưu trữ hoặc chưa được xuất bản.</p>
        <Button asChild className="mt-6"><Link href="/">Về trang chủ</Link></Button>
      </div>
    </main>
  );
}
