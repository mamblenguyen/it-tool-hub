"use client";

// Khởi động PWA (service worker, sự kiện cài đặt) và hiện thông báo khi có phiên bản mới. Đặt một lần trong layout gốc.
import { useEffect, useState, useSyncExternalStore } from "react";
import { RefreshCw, X } from "lucide-react";
import { applyUpdate, pwaStore, startPwa } from "./pwa-store";

export function PwaProvider() {
  useEffect(() => startPwa(), []);
  const { updateReady } = useSyncExternalStore(pwaStore.subscribe, pwaStore.get, pwaStore.getServer);
  const [dismissed, setDismissed] = useState(false);
  if (!updateReady || dismissed) return null;
  return (
    <div role="status" className="fixed bottom-4 left-1/2 z-[100] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl border bg-card p-3 text-sm shadow-lg">
      <RefreshCw className="size-4 shrink-0 text-violet-600 dark:text-violet-300" />
      <span className="flex-1">IT Tool Hub có phiên bản mới.</span>
      <button type="button" onClick={applyUpdate} className="rounded-md bg-violet-600 px-3 py-1.5 font-medium text-white hover:bg-violet-500">
        Tải lại
      </button>
      <button type="button" aria-label="Để sau" onClick={() => setDismissed(true)} className="rounded-md p-1 text-muted-foreground hover:bg-muted">
        <X className="size-4" />
      </button>
    </div>
  );
}
