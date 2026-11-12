"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2, Search } from "lucide-react";
import { Badge } from "@/components/ui/form";
import { MethodBadge } from "@/modules/docs/components/docs/method-badge";

type DocHit = { id: string; title: string; excerpt: string; href: string; group: string };
type EpHit = { id: string; title: string; method: string; path: string; href: string; deprecated: boolean };
type Results = { docs: DocHit[]; endpoints: EpHit[] };

export function SearchDialog() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Reset when the dialog closes (adjusted during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setQuery("");
      setResults(null);
    }
  }
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  // Debounced fetch; stale responses are cancelled.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (res.ok) {
          setResults(await res.json());
          setActive(0);
        }
      } catch {
        /* aborted */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  const shown = query.trim().length >= 2 ? results : null;
  const flat = shown ? [...shown.docs.map((d) => d.href), ...shown.endpoints.map((e) => e.href)] : [];
  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router],
  );

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && flat[active]) go(flat[active]);
  };

  const empty = shown && flat.length === 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full max-w-xs cursor-pointer items-center gap-2 rounded-md border bg-card px-3 text-sm text-muted-foreground hover:bg-muted"
        aria-label="Tìm kiếm"
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">Tìm kiếm…</span>
        <kbd className="hidden rounded border bg-muted px-1.5 text-xs sm:inline">Ctrl K</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Tìm kiếm" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="w-full max-w-xl overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl">
            <div className="flex items-center gap-2 border-b px-4">
              <Search className="size-4 text-muted-foreground" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onInputKey}
                placeholder="Tìm tài liệu, endpoint, ví dụ: POST /users"
                className="h-12 flex-1 bg-transparent text-sm outline-none"
                aria-label="Từ khóa tìm kiếm"
              />
              {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-2">
              {!shown && !loading && <p className="p-6 text-center text-sm text-muted-foreground">Nhập ít nhất 2 ký tự để tìm kiếm.</p>}
              {empty && <p className="p-6 text-center text-sm text-muted-foreground">Không tìm thấy kết quả cho “{query}”.</p>}
              {shown && shown.docs.length > 0 && (
                <Section title="Tài liệu">
                  {shown.docs.map((d, i) => (
                    <button key={d.id} type="button" onMouseEnter={() => setActive(i)} onClick={() => go(d.href)} className={`flex w-full cursor-pointer gap-3 rounded-md p-2 text-left ${active === i ? "bg-accent" : ""}`}>
                      <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{d.title} <span className="text-xs font-normal text-muted-foreground">· {d.group}</span></span>
                        <span className="block truncate text-xs text-muted-foreground">{d.excerpt}</span>
                      </span>
                    </button>
                  ))}
                </Section>
              )}
              {shown && shown.endpoints.length > 0 && (
                <Section title="API endpoints">
                  {shown.endpoints.map((e, j) => {
                    const i = shown.docs.length + j;
                    return (
                      <button key={e.id} type="button" onMouseEnter={() => setActive(i)} onClick={() => go(e.href)} className={`flex w-full cursor-pointer items-center gap-3 rounded-md p-2 text-left ${active === i ? "bg-accent" : ""}`}>
                        <MethodBadge method={e.method} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-mono text-xs">{e.path}</span>
                          <span className="block truncate text-xs text-muted-foreground">{e.title}</span>
                        </span>
                        {e.deprecated && <Badge tone="amber">Deprecated</Badge>}
                      </button>
                    );
                  })}
                </Section>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-2">
      <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      {children}
    </div>
  );
}
