"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemePicker } from "@/components/theme/ThemePicker";
import { MODE_KEY } from "@/components/theme/themes";

/**
 * Bộ chọn giao diện + nút sáng/tối. The mode button flips the `dark` class and remembers the choice; icons switch via
 * CSS (`dark:`), so no React state is needed. It is hidden for dark-only themes (see themes.css).
 */
export function ThemeToggle() {
  function toggle() {
    const dark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", dark);
    try {
      window.localStorage.setItem(MODE_KEY, dark ? "dark" : "light");
    } catch {
      /* storage unavailable: the choice just lasts for this page view */
    }
  }
  return (
    <span className="flex items-center gap-1">
      <ThemePicker />
      <Button variant="ghost" size="icon" aria-label="Chuyển chế độ sáng/tối" onClick={toggle} className="mode-toggle">
        <Sun className="hidden size-4 dark:block" />
        <Moon className="size-4 dark:hidden" />
      </Button>
    </span>
  );
}
