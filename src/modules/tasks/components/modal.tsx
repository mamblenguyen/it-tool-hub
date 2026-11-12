"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/core/utils";

/** Popup dùng chung của tool Công việc: Esc / bấm nền để đóng, khóa cuộn trang phía sau. */
export function Modal({
  title,
  subtitle,
  onClose,
  children,
  size = "md",
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  size?: "md" | "lg";
}) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto p-4 sm:pt-[8vh]" role="dialog" aria-modal="true">
      <button type="button" aria-label="Đóng" className="fixed inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cn("relative flex max-h-[84vh] w-full flex-col overflow-hidden rounded-2xl border bg-popover shadow-2xl", size === "lg" ? "max-w-2xl" : "max-w-lg")}>
        <header className="flex items-start gap-3 border-b px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold leading-tight">{title}</h2>
            {subtitle && <div className="mt-0.5 text-sm text-muted-foreground">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="size-4" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
