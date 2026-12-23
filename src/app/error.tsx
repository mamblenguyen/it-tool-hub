"use client";

import Link from "@/components/link";
import { Button } from "@/components/ui/button";

/**
 * Shown when a page throws. In production Next.js hides the real message from the browser and only provides a
 * `digest`; the same digest is printed in the server log (Vercel → Logs), so it identifies the exact failure.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center px-4 text-center">
      <div className="max-w-md">
        <h1 className="text-2xl font-bold">Đã xảy ra lỗi</h1>
        <p className="mt-2 text-muted-foreground">Hệ thống không xử lý được yêu cầu. Bạn thử tải lại; nếu vẫn lỗi, gửi mã bên dưới cho người quản trị.</p>
        {error.digest && (
          <p className="mt-3 text-sm">
            Mã lỗi: <code className="select-all rounded bg-muted px-1.5 py-0.5 font-mono">{error.digest}</code>
          </p>
        )}
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={reset}>Thử lại</Button>
          <Button asChild variant="outline">
            <Link href="/">Về trang chủ</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
