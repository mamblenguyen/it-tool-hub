import { compareVersions } from "@/modules/docs/lib/endpoint-diff";

type Item = { versionLabel: string | null; changeKind: string; breaking: boolean; changedAt: Date | string | null; createdAt: Date | string };

export type VersionSection<T> = {
  /** null = endpoints loaded before versions were tracked */
  label: string | null;
  date: Date | null;
  items: T[];
  counts: { NEW: number; UPDATED: number; DEPRECATED: number; REMOVED: number; breaking: number };
};

/**
 * Splits a module's endpoints by the version their current content belongs to, highest version first
 * (natural order: 1.10.0 above 1.9.0). Endpoints loaded before versions were tracked come last.
 */
export function splitByVersion<T extends Item>(items: T[]): VersionSection<T>[] {
  const map = new Map<string, VersionSection<T>>();
  for (const it of items) {
    const key = it.versionLabel ?? "\u0000";
    let s = map.get(key);
    if (!s) {
      s = { label: it.versionLabel, date: null, items: [], counts: { NEW: 0, UPDATED: 0, DEPRECATED: 0, REMOVED: 0, breaking: 0 } };
      map.set(key, s);
    }
    s.items.push(it);
    const when = new Date(it.changedAt ?? it.createdAt);
    if (!Number.isNaN(when.getTime()) && (!s.date || when > s.date)) s.date = when;
    if (it.changeKind in s.counts) s.counts[it.changeKind as keyof VersionSection<T>["counts"]]++;
    if (it.breaking && it.changeKind !== "INITIAL") s.counts.breaking++;
  }
  return [...map.values()].sort((a, b) => {
    if (a.label === null || b.label === null) return a.label === b.label ? 0 : a.label === null ? 1 : -1;
    return compareVersions(b.label, a.label) || (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0);
  });
}
