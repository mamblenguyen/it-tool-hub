import { compareVersions } from "@/modules/docs/lib/endpoint-diff";
import { readNotes, type StoredNote } from "@/modules/docs/lib/endpoint-change";

/** One version of one endpoint: the current one or an archived revision. */
type Event = { versionLabel: string | null; changeKind: string; breaking: boolean; changeNotes: unknown; changedAt: Date | string | null };

export type ChangelogEndpoint = Event & {
  id: string;
  slug: string;
  method: string;
  path: string;
  summary: string;
  group: { slug: string; title: string };
  revisions: (Event & { revision: number })[];
};

export type ChangelogSection = "BREAKING" | "NEW" | "UPDATED" | "DEPRECATED" | "REMOVED";

export type ChangelogItem = {
  endpointId: string;
  slug: string;
  method: string;
  path: string;
  summary: string;
  group: { slug: string; title: string };
  notes: StoredNote[];
  /** false = a later version of this endpoint exists, the link goes to the current one */
  current: boolean;
};

export type Release = {
  label: string;
  date: Date | null;
  sections: { kind: ChangelogSection; items: ChangelogItem[] }[];
  total: number;
};

/** Order of the sections inside a release, like "Keep a Changelog": what needs action first. */
export const SECTION_ORDER: ChangelogSection[] = ["BREAKING", "REMOVED", "DEPRECATED", "NEW", "UPDATED"];

export const SECTION_LABEL: Record<ChangelogSection, string> = {
  BREAKING: "Thay đổi phá vỡ (Breaking)",
  REMOVED: "Đã gỡ",
  DEPRECATED: "Deprecated",
  NEW: "Thêm mới",
  UPDATED: "Thay đổi",
};

function sectionOf(e: Event): ChangelogSection | null {
  switch (e.changeKind) {
    case "NEW":
      return "NEW";
    case "REMOVED":
      return "REMOVED";
    case "DEPRECATED":
      return "DEPRECATED";
    case "UPDATED":
      return e.breaking ? "BREAKING" : "UPDATED";
    default:
      return null; // INITIAL: part of the first load, not a release note
  }
}

/**
 * Builds the API changelog from the endpoints and their archived revisions: one release per version label,
 * highest version first, each split into sections. Nothing is stored separately, so the changelog is always
 * in step with the endpoints.
 */
export function buildChangelog(endpoints: ChangelogEndpoint[]): Release[] {
  const releases = new Map<string, { label: string; date: Date | null; bySection: Map<ChangelogSection, ChangelogItem[]> }>();
  for (const ep of endpoints) {
    const events = [{ ...ep, current: true }, ...ep.revisions.map((r) => ({ ...r, current: false }))];
    for (const ev of events) {
      const kind = sectionOf(ev);
      if (!kind || !ev.versionLabel) continue;
      let rel = releases.get(ev.versionLabel);
      if (!rel) {
        rel = { label: ev.versionLabel, date: null, bySection: new Map() };
        releases.set(ev.versionLabel, rel);
      }
      const when = ev.changedAt ? new Date(ev.changedAt) : null;
      if (when && !Number.isNaN(when.getTime()) && (!rel.date || when > rel.date)) rel.date = when;
      const list = rel.bySection.get(kind) ?? [];
      list.push({ endpointId: ep.id, slug: ep.slug, method: ep.method, path: ep.path, summary: ep.summary, group: ep.group, notes: readNotes(ev.changeNotes), current: ev.current });
      rel.bySection.set(kind, list);
    }
  }
  return [...releases.values()]
    .map((r) => {
      const sections = SECTION_ORDER.filter((k) => r.bySection.has(k)).map((kind) => ({
        kind,
        items: r.bySection.get(kind)!.sort((a, b) => a.group.title.localeCompare(b.group.title, "vi") || a.path.localeCompare(b.path) || a.method.localeCompare(b.method)),
      }));
      return { label: r.label, date: r.date, sections, total: sections.reduce((n, s) => n + s.items.length, 0) };
    })
    .sort((a, b) => compareVersions(b.label, a.label));
}

/** "Thêm ở v1.0.0 · Cập nhật ở v1.4.0" data for an endpoint header. */
export function endpointHistory(ep: { versionLabel: string | null; revision: number; changeKind: string; revisions: { revision: number; versionLabel: string | null }[] }): { added: string | null; updated: string | null } {
  const first = [...ep.revisions].sort((a, b) => a.revision - b.revision)[0];
  const added = first ? first.versionLabel : ep.versionLabel;
  const updated = ep.revision > 1 && ep.versionLabel !== added ? ep.versionLabel : null;
  return { added, updated };
}

export const versionName = (label: string | null | undefined) => (label ? (/^\d/.test(label) ? `v${label}` : label) : "");
