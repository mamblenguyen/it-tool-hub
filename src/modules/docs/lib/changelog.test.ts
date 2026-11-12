import { describe, expect, it } from "vitest";
import { buildChangelog, endpointHistory, type ChangelogEndpoint } from "@/modules/docs/lib/changelog";

const g = { slug: "doi-tac", title: "Đối tác" };
const ep = (over: Partial<ChangelogEndpoint>): ChangelogEndpoint => ({
  id: "x", slug: "x", method: "GET", path: "/x", summary: "X", group: g,
  versionLabel: "1.0.0", changeKind: "INITIAL", breaking: false, changeNotes: null, changedAt: "2026-11-01", revisions: [], ...over,
});

describe("buildChangelog", () => {
  it("one release per version, highest first, sections ordered by urgency, first load left out", () => {
    const releases = buildChangelog([
      ep({ id: "a", path: "/partners", versionLabel: "1.2.0", changeKind: "UPDATED", breaking: true, changeNotes: [{ text: "Bỏ field `phone`", breaking: true }], changedAt: "2026-11-05",
        revisions: [{ revision: 2, versionLabel: "1.1.0", changeKind: "UPDATED", breaking: false, changeNotes: ["Thêm field `x`"], changedAt: "2026-11-03" }, { revision: 1, versionLabel: "1.0.0", changeKind: "INITIAL", breaking: false, changeNotes: null, changedAt: "2026-11-01" }] }),
      ep({ id: "b", method: "DELETE", path: "/partners/{id}", versionLabel: "1.2.0", changeKind: "REMOVED", breaking: true, changedAt: "2026-11-05" }),
      ep({ id: "c", path: "/links", versionLabel: "1.10.0", changeKind: "NEW", changedAt: "2026-11-06" }),
      ep({ id: "d", path: "/old" }),
    ]);
    expect(releases.map((r) => `${r.label}:${r.sections.map((s) => `${s.kind}=${s.items.map((i) => i.endpointId).join(",")}`).join(" ")}`)).toEqual([
      "1.10.0:NEW=c",
      "1.2.0:BREAKING=a REMOVED=b",
      "1.1.0:UPDATED=a",
    ]);
    expect(releases[1].sections[0].items[0]).toMatchObject({ current: true, notes: [{ text: "Bỏ field `phone`", breaking: true }] });
    expect(releases[2].sections[0].items[0]).toMatchObject({ current: false, notes: [{ text: "Thêm field `x`" }] });
    expect(releases[1].date?.toISOString().slice(0, 10)).toBe("2026-11-05");
  });

  it("endpointHistory tells when an endpoint was added and last changed", () => {
    expect(endpointHistory({ versionLabel: "1.4.0", revision: 3, changeKind: "UPDATED", revisions: [{ revision: 2, versionLabel: "1.1.0" }, { revision: 1, versionLabel: "1.0.0" }] })).toEqual({ added: "1.0.0", updated: "1.4.0" });
    expect(endpointHistory({ versionLabel: "1.3.0", revision: 1, changeKind: "NEW", revisions: [] })).toEqual({ added: "1.3.0", updated: null });
  });
});
