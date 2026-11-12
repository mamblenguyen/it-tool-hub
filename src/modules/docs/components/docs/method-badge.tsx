import { cn } from "@/core/utils";

const COLORS: Record<string, string> = {
  GET: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  POST: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  PUT: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  PATCH: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  DELETE: "bg-red-500/15 text-red-700 dark:text-red-300",
};

export function MethodBadge({ method, className }: { method: string; className?: string }) {
  return (
    <span className={cn("inline-flex w-14 shrink-0 justify-center rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold ring-1 ring-inset ring-current/15", COLORS[method] ?? "bg-muted text-muted-foreground", className)}>
      {method}
    </span>
  );
}
