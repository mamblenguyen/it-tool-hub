"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/core/utils";

export type CodeTab = { id: string; label: string; raw: string; html: string };

const STORAGE_KEY = "docs:code-lang";
const EVENT = "docs:code-lang-change";

function readSaved(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function CodeTabs({ tabs }: { tabs: CodeTab[] }) {
  // Preferred language lives in localStorage; useSyncExternalStore keeps SSR and hydration consistent.
  const saved = useSyncExternalStore(subscribe, readSaved, () => null);
  const [chosen, setChosen] = useState<string | null>(null);
  const active = chosen ?? (tabs.some((t) => t.id === saved) ? saved : tabs[0]?.id);
  const [copied, setCopied] = useState(false);
  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  if (!current) return null;

  async function copy() {
    await navigator.clipboard.writeText(current.raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-muted/50">
      <div className="flex items-center justify-between border-b px-2">
        <div role="tablist" className="flex">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={t.id === current.id}
              onClick={() => {
                setChosen(t.id);
                try {
                  window.localStorage.setItem(STORAGE_KEY, t.id);
                  window.dispatchEvent(new Event(EVENT));
                } catch {
                  /* storage unavailable */
                }
              }}
              className={cn("cursor-pointer px-3 py-2 text-xs font-medium", t.id === current.id ? "border-b-2 border-primary text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button onClick={copy} className="flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted" aria-label="Sao chép code">
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Đã chép" : "Chép"}
        </button>
      </div>
      {/* html comes from Shiki on the server, which escapes the source code */}
      <div className="doc-prose [&_pre]:m-0 [&_pre]:rounded-none [&_pre]:border-0" dangerouslySetInnerHTML={{ __html: current.html }} />
    </div>
  );
}
