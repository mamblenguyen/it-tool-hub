"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function MobileNav({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Close the drawer after navigating (state adjusted during render, not in an effect).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }
  return (
    <div className="lg:hidden">
      <Button variant="ghost" size="icon" aria-label="Mở menu" onClick={() => setOpen(true)}>
        <Menu className="size-5" />
      </Button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/40" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="h-full w-72 max-w-[85vw] overflow-y-auto bg-background p-4 shadow-xl">
            <Button variant="ghost" size="icon" className="mb-2" aria-label="Đóng menu" onClick={() => setOpen(false)}>
              <X className="size-5" />
            </Button>
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
