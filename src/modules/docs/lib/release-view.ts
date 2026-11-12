/**
 * "Which version of the docs am I reading?" — like the Next.js docs version menu (Latest · Version 15 · …).
 * Versions come from the imports themselves (info.version / x-version), nothing to configure.
 * Pure functions, safe in client components; covered by release-view.test.ts.
 */
import { compareVersions } from "@/modules/docs/lib/endpoint-diff";

/** URL query parameter holding the selected version ("?v=1.0.0"); absent = Latest. */
export const VERSION_PARAM = "v";

export type VersionOption = { major: string; label: string; title: string; latest: boolean };

/** "1.4.0" → "1", "v2.0.0" → "2", "2026.11.05" → "2026", "beta" → "beta". */
export function majorOf(label: string | null | undefined): string | null {
  if (!label) return null;
  const clean = label.replace(/^v/i, "");
  const m = /^(\d+)/.exec(clean);
  return m ? m[1] : clean;
}

/** One entry per major version, newest first, each pointing at the highest label of that major. */
export function buildVersionMenu(labels: Iterable<string | null | undefined>): VersionOption[] {
  const best = new Map<string, string>();
  for (const l of labels) {
    const major = majorOf(l);
    if (!major || !l) continue;
    const cur = best.get(major);
    if (!cur || compareVersions(l, cur) > 0) best.set(major, l);
  }
  return [...best.entries()]
    .sort((a, b) => compareVersions(b[1], a[1]))
    .map(([major, label], i) => ({ major, label, title: i === 0 ? "Latest" : `Version ${major}`, latest: i === 0 }));
}

/**
 * The version being read for a ?v= value, defaulting to Latest. The value may be a menu entry, a major ("1") or
 * any exact version ("1.0.0" inside "Version 1 · 1.4.0"): the docs are then shown exactly as in that version.
 */
export function selectedOption(menu: VersionOption[], param: string | null | undefined): VersionOption | null {
  if (!menu.length) return null;
  if (!param) return menu[0];
  const exact = menu.find((o) => o.label === param);
  if (exact) return exact;
  const major = menu.find((o) => o.major === majorOf(param));
  if (!major) return menu[0];
  // A bare major ("1") means that major's newest version; anything else is an exact older version.
  return param.replace(/^v/i, "") === major.major ? major : { ...major, label: param, latest: false };
}

/** One version of an endpoint: the current one (`current: true`) or an archived revision. */
export type EndpointState<T = unknown> = { revision: number; versionLabel: string | null; changeKind: string; breaking: boolean; current: boolean; data: T };

/**
 * The state of an endpoint as it was in version `label` (the newest state not newer than it).
 * null = the endpoint did not exist yet in that version. States without a label (loaded before versions
 * were tracked) count as the oldest.
 */
export function stateAt<T>(states: EndpointState<T>[], label: string | null): EndpointState<T> | null {
  const ordered = [...states].sort((a, b) => a.revision - b.revision);
  if (!label) return ordered.at(-1) ?? null;
  let found: EndpointState<T> | null = null;
  for (const s of ordered) if (!s.versionLabel || compareVersions(s.versionLabel, label) <= 0) found = s;
  return found;
}

/**
 * Whether to put a mark (Mới / Cập nhật / …) on a state when reading `option`:
 * changes made in the same major version are marked; deprecated / removed always are.
 */
export function isMarked(state: { versionLabel: string | null; changeKind: string }, option: VersionOption | null): boolean {
  if (state.changeKind === "DEPRECATED" || state.changeKind === "REMOVED") return true;
  if (state.changeKind !== "NEW" && state.changeKind !== "UPDATED") return false;
  return !!option && majorOf(state.versionLabel) === option.major;
}

/** Adds ?v= to a docs link when an older version is being read. */
export function withVersion(href: string, option: VersionOption | null): string {
  if (!option || option.latest) return href;
  const [path, hash] = href.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}${VERSION_PARAM}=${encodeURIComponent(option.label)}${hash ? `#${hash}` : ""}`;
}
