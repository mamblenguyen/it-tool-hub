"use client";

// Nút "Cài ứng dụng" trên thanh trên cùng của Hub.
//  - Chrome / Edge (Windows, macOS, Linux, ChromeOS, Android): mở hộp thoại cài đặt của trình duyệt.
//  - iPhone / iPad (Safari) và Safari trên Mac: không có hộp thoại tự động → hiện hướng dẫn từng bước.
//  - Đã cài (đang chạy trong cửa sổ ứng dụng) hoặc trình duyệt không hỗ trợ (Firefox desktop): không hiện.
import { useState, useSyncExternalStore } from "react";
import { MonitorDown, X } from "lucide-react";
import { promptInstall, pwaStore } from "./pwa-store";

const GUIDE: Record<"ios" | "safari-mac", { title: string; steps: string[] }> = {
  ios: {
    title: "Cài IT Tool Hub lên iPhone / iPad",
    steps: ["Mở trang này bằng Safari.", "Bấm nút Chia sẻ (hình vuông có mũi tên lên) ở thanh dưới.", "Chọn “Thêm vào MH chính” (Add to Home Screen) rồi bấm “Thêm”."],
  },
  "safari-mac": {
    title: "Cài IT Tool Hub trên Mac (Safari)",
    steps: ["Trên thanh menu, chọn File (Tệp).", "Chọn “Add to Dock…” (Thêm vào Dock).", "Bấm “Add” — IT Tool Hub xuất hiện trong Dock và Launchpad."],
  },
};

export function InstallAppButton() {
  const { canPrompt, standalone, platform } = useSyncExternalStore(pwaStore.subscribe, pwaStore.get, pwaStore.getServer);
  const [guideOpen, setGuideOpen] = useState(false);
  const guide = platform === "ios" || platform === "safari-mac" ? GUIDE[platform] : null;

  if (standalone || (!canPrompt && !guide)) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => (canPrompt ? void promptInstall() : setGuideOpen((o) => !o))}
        className="flex h-9 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
        title="Cài IT Tool Hub như một ứng dụng trên máy"
      >
        <MonitorDown className="size-4" />
        <span className="hidden sm:inline">Cài ứng dụng</span>
      </button>
      {guideOpen && guide && (
        <div role="dialog" aria-label={guide.title} className="absolute right-0 top-11 z-50 w-72 rounded-xl border bg-card p-4 text-sm shadow-lg">
          <div className="mb-2 flex items-start gap-2">
            <p className="flex-1 font-semibold">{guide.title}</p>
            <button type="button" aria-label="Đóng" onClick={() => setGuideOpen(false)} className="rounded p-0.5 text-muted-foreground hover:bg-muted">
              <X className="size-4" />
            </button>
          </div>
          <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
            {guide.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
