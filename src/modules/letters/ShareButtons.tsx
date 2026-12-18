"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const noop = () => () => {};

/** Gửi thư cho người khác đọc: chia sẻ qua ứng dụng của máy (Zalo, Messenger...) nếu có, không thì chép liên kết. */
export function ShareButtons({ path, title, text }: { path: string; title: string; text: string }) {
  const canShare = useSyncExternalStore(noop, () => typeof navigator.share === "function", () => false);
  const [done, setDone] = useState("");
  const flash = (msg: string) => {
    setDone(msg);
    setTimeout(() => setDone(""), 2000);
  };
  const url = () => `${window.location.origin}${path}`;

  const copy = async (value: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(value);
      flash(msg);
    } catch {
      flash("Trình duyệt không cho sao chép, hãy bôi đen và nhấn Ctrl+C");
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title, text, url: url() });
    } catch (e) {
      // người dùng đóng bảng chia sẻ thì không báo gì
      if (!(e instanceof DOMException && e.name === "AbortError")) await copy(url(), "Đã chép liên kết");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canShare ? (
        <Button type="button" size="sm" onClick={share}><Share2 className="size-4" /> Gửi cho người khác</Button>
      ) : (
        <Button type="button" size="sm" onClick={() => void copy(url(), "Đã chép liên kết, dán vào Zalo hoặc Messenger để gửi")}><Share2 className="size-4" /> Chép liên kết để gửi</Button>
      )}
      <Button type="button" size="sm" variant="outline" onClick={() => void copy(`${title}\n\n${text}\n\n${url()}`, "Đã chép cả bức thư")}><Copy className="size-4" /> Chép cả thư</Button>
      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(path)}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-8 items-center rounded-md border px-3 text-xs font-medium hover:bg-muted"
        onClick={(e) => {
          // địa chỉ đầy đủ chỉ biết ở trình duyệt: gán lúc bấm, còn lần vẽ đầu giống hệt nhau ở máy chủ và trình duyệt
          e.currentTarget.href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url())}`;
        }}
      >
        Facebook
      </a>
      <span role="status" aria-live="polite" className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
        {done && <><Check className="size-3.5" /> {done}</>}
      </span>
    </div>
  );
}
