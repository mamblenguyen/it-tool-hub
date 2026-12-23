"use client";

import Link from "@/components/link";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronsUpDown, Tag } from "lucide-react";
import { cn } from "@/core/utils";
import { withVersion, type VersionOption } from "@/modules/docs/lib/release-view";

const vName = (label: string) => (/^\d/.test(label) ? `v${label}` : label);

/** Version switcher at the top of the sidebar, like the Next.js docs: "Latest v2.0.0 / Version 1 v1.0.0". */
export function VersionMenu({ options, selected, pathname }: { options: VersionOption[]; selected: VersionOption | null; pathname: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (!selected) return null;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Phiên bản tài liệu: ${selected.title} ${vName(selected.label)}`}
        onClick={() => setOpen((o) => !o)}
        className={cn("flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-muted", open && "bg-muted")}
      >
        <VersionIcon active />
        <span className="min-w-0 flex-1">
          <span className="block font-medium leading-tight">{selected.title}</span>
          <span className="block font-mono text-xs text-muted-foreground">{vName(selected.label)}</span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <ul role="listbox" aria-label="Chọn phiên bản" className="absolute inset-x-0 top-full z-30 mt-1 space-y-0.5 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg">
          {options.map((o) => {
            const active = o.major === selected.major;
            return (
              <li key={o.label} role="option" aria-selected={active}>
                <Link
                  href={o.latest ? pathname : withVersion(pathname, o)}
                  onClick={() => setOpen(false)}
                  className={cn("flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-muted", active && "bg-muted/60")}
                >
                  <VersionIcon active={active} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium leading-tight">{o.title}</span>
                    <span className="block font-mono text-xs text-muted-foreground">{vName(o.label)}</span>
                  </span>
                  {active && <Check className="size-4 shrink-0" />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function VersionIcon({ active }: { active?: boolean }) {
  return (
    <span className={cn("grid size-8 shrink-0 place-items-center rounded-md border", active ? "border-primary/30 bg-accent text-primary" : "bg-muted text-muted-foreground")}>
      <Tag className="size-4" />
    </span>
  );
}
