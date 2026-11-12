import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/form";
import { cn } from "@/core/utils";
import { BREAKING_META, CHANGE_META, visibleChange } from "@/modules/docs/lib/endpoint-change";

/** "Mới" / "Cập nhật" / "Deprecated" / "Đã gỡ" plus "Breaking" when the change can break existing client code. */
export function ChangeBadges({
  kind,
  breaking,
  changedAt,
  onlyRecent = false,
  compact = false,
  className,
}: {
  kind: string;
  breaking?: boolean;
  changedAt?: Date | string | null;
  onlyRecent?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const shown = visibleChange(kind, changedAt, onlyRecent);
  if (!shown) return null;
  const meta = CHANGE_META[shown];
  const showBreaking = breaking && shown !== "REMOVED";
  if (compact) {
    return (
      <span className={cn("inline-flex shrink-0 gap-0.5", className)}>
        <span title={meta.hint} className={cn("rounded px-1 py-px text-[9px] font-bold leading-tight", TONE[meta.tone])}>{meta.short}</span>
        {showBreaking && <span title={BREAKING_META.hint} className={cn("rounded px-1 py-px text-[9px] font-bold leading-tight", TONE.red)}>!</span>}
      </span>
    );
  }
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1", className)}>
      <Badge tone={meta.tone} title={meta.hint}>{meta.label}</Badge>
      {showBreaking && (
        <Badge tone="red" title={BREAKING_META.hint} className="gap-1">
          <AlertTriangle className="size-3" /> {BREAKING_META.label}
        </Badge>
      )}
    </span>
  );
}

const TONE = {
  muted: "bg-muted text-muted-foreground",
  green: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  red: "bg-red-500/15 text-red-700 dark:text-red-300",
  blue: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
} as const;

/** Small legend so readers know what each mark means. */
export function ChangeLegend({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground", className)}>
      {(Object.keys(CHANGE_META) as (keyof typeof CHANGE_META)[]).map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <Badge tone={CHANGE_META[k].tone}>{CHANGE_META[k].label}</Badge>
          <span>{CHANGE_META[k].hint}</span>
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <Badge tone="red" className="gap-1"><AlertTriangle className="size-3" /> {BREAKING_META.label}</Badge>
        <span>{BREAKING_META.hint}</span>
      </span>
    </div>
  );
}
