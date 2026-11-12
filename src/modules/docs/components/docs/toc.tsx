"use client";

import { useEffect, useState } from "react";
import { cn } from "@/core/utils";
import type { TocItem } from "@/modules/docs/lib/markdown";

export function Toc({ items }: { items: TocItem[] }) {
  const [active, setActive] = useState<string | null>(items[0]?.id ?? null);

  useEffect(() => {
    if (!items.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-80px 0px -70% 0px" },
    );
    items.forEach((i) => {
      const el = document.getElementById(i.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [items]);

  if (!items.length) return null;
  return (
    <nav aria-label="Mục lục" className="text-sm">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide">Trên trang này</p>
      <ul className="space-y-1 border-l">
        {items.map((i) => (
          <li key={i.id}>
            <a href={`#${i.id}`} className={cn("-ml-px block border-l py-0.5 pl-3 hover:text-foreground", i.depth === 3 && "pl-6", active === i.id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground")}>
              {i.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
