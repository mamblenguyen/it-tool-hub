/** API group titles may look like "Admin · Phòng": the part before the separator is the section the group belongs to. */
export const SECTION_SEPARATOR = " · ";

export type SectionEntry<T> = { kind: "section"; name: string; items: (T & { label: string })[] } | { kind: "flat"; item: T & { label: string } };

/** Removes ordering prefixes such as "01 ", "2. " or "003 - " from a displayed label. */
export function stripLeadingOrder(label: string): string {
  return label.replace(/^\s*\d+\s*(?:[.):-]\s*)?/, "").trimStart();
}

export function splitTitle(title: string): { section: string | null; label: string } {
  const i = title.indexOf(SECTION_SEPARATOR);
  if (i <= 0) return { section: null, label: stripLeadingOrder(title) };
  return {
    section: stripLeadingOrder(title.slice(0, i).trim()),
    label: stripLeadingOrder(title.slice(i + SECTION_SEPARATOR.length).trim() || title),
  };
}

export function displayGroupTitle(title: string): string {
  const { section, label } = splitTitle(title);
  return section ? `${section}${SECTION_SEPARATOR}${label}` : label;
}

/**
 * Collects groups that share a section prefix into one entry, keeping the order of first appearance.
 * Groups without a prefix stay flat, so projects that never use "Section · Name" look exactly as before.
 */
export function groupBySection<T extends { title: string }>(groups: T[]): SectionEntry<T>[] {
  const out: SectionEntry<T>[] = [];
  const byName = new Map<string, Extract<SectionEntry<T>, { kind: "section" }>>();
  for (const g of groups) {
    const { section, label } = splitTitle(g.title);
    const item = { ...g, label };
    if (!section) {
      out.push({ kind: "flat", item });
      continue;
    }
    let entry = byName.get(section);
    if (!entry) {
      entry = { kind: "section", name: section, items: [] };
      byName.set(section, entry);
      out.push(entry);
    }
    entry.items.push(item);
  }
  return out;
}

export const SUB_SEPARATOR = " - ";

export type SubEntry<T> = { kind: "sub"; name: string; items: (T & { subLabel: string })[] } | { kind: "flat"; item: T };

/**
 * Second level: labels such as "Kho - Nhập kho" and "Kho - Xuất kho" fold under "Kho".
 * A prefix shared by only one item stays flat with its full label.
 */
export function foldSubSections<T extends { label: string }>(items: T[]): SubEntry<T>[] {
  const prefixOf = (label: string) => {
    const i = label.indexOf(SUB_SEPARATOR);
    return i > 0 ? label.slice(0, i).trim() : null;
  };
  const counts = new Map<string, number>();
  for (const it of items) {
    const pre = prefixOf(it.label);
    if (pre) counts.set(pre, (counts.get(pre) ?? 0) + 1);
  }
  const out: SubEntry<T>[] = [];
  const byName = new Map<string, Extract<SubEntry<T>, { kind: "sub" }>>();
  for (const it of items) {
    const pre = prefixOf(it.label);
    if (!pre || (counts.get(pre) ?? 0) < 2) {
      out.push({ kind: "flat", item: it });
      continue;
    }
    let entry = byName.get(pre);
    if (!entry) {
      entry = { kind: "sub", name: pre, items: [] };
      byName.set(pre, entry);
      out.push(entry);
    }
    entry.items.push({ ...it, subLabel: it.label.slice(it.label.indexOf(SUB_SEPARATOR) + SUB_SEPARATOR.length).trim() });
  }
  return out;
}
