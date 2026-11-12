"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Flips the `dark` class and remembers the choice. Icons switch via CSS (`dark:`), so no React state is needed. */
export function ThemeToggle() {
  function toggle() {
    const dark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", dark);
    try {
      window.localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {
      /* storage unavailable: the choice just lasts for this page view */
    }
  }
  return (
    <Button variant="ghost" size="icon" aria-label="Chuyển chế độ sáng/tối" onClick={toggle}>
      <Sun className="hidden size-4 dark:block" />
      <Moon className="size-4 dark:hidden" />
    </Button>
  );
}
