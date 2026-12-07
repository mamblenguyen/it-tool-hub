"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { Check, Palette } from "lucide-react";
import { cn } from "@/core/utils";
import { applyTheme, isThemeId, THEMES, type ThemeId } from "./themes";

/** Theme hiện tại đọc thẳng từ <html data-theme>, nên mọi bộ chọn trên trang luôn khớp nhau. */
function useTheme(): ThemeId {
  return useSyncExternalStore(
    (cb) => {
      const observer = new MutationObserver(cb);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      return () => observer.disconnect();
    },
    () => {
      const value = document.documentElement.getAttribute("data-theme");
      return isThemeId(value) ? value : "classic";
    },
    () => "classic",
  );
}

export function ThemeGrid({ className }: { className?: string }) {
  const current = useTheme();
  return (
    <ul className={cn("grid gap-2", className)}>
      {THEMES.map((t) => (
        <li key={t.id}>
          <button
            type="button"
            onClick={() => applyTheme(t.id)}
            aria-pressed={current === t.id}
            className={cn("flex w-full cursor-pointer items-center gap-3 rounded-lg border p-2 text-left text-sm hover:bg-muted", current === t.id && "border-primary ring-2 ring-primary/40")}
          >
            {/* ô màu xem trước dùng màu cố định của chính theme đó */}
            <span aria-hidden className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-md border" style={{ background: t.swatch[0] }}>
              <span className="size-4 rounded-full" style={{ background: t.swatch[1] }} />
              <span className="absolute inset-x-0 bottom-0 h-2" style={{ background: t.swatch[2] }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{t.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{t.hint}</span>
            </span>
            {current === t.id && <Check className="size-4 text-primary" />}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ThemePicker() {
  const ref = useRef<HTMLDetailsElement>(null);
  // bấm ra ngoài hoặc nhấn Esc thì đóng bảng chọn
  useEffect(() => {
    const close = (e: Event) => {
      const box = ref.current;
      if (!box?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.contains(e.target as Node)) box.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  return (
    <details ref={ref} className="theme-picker relative">
      <summary aria-label="Chọn giao diện" title="Chọn giao diện" className="grid size-9 cursor-pointer list-none place-items-center rounded-md hover:bg-muted [&::-webkit-details-marker]:hidden">
        <Palette className="size-4" />
      </summary>
      <div className="absolute right-0 top-full z-[70] mt-1 max-h-[75vh] w-72 overflow-y-auto rounded-xl border bg-popover p-2 text-popover-foreground shadow-lg">
        <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Giao diện</p>
        <ThemeGrid />
      </div>
    </details>
  );
}
