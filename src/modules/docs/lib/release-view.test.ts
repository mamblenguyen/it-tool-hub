import { describe, expect, it } from "vitest";
import { buildVersionMenu, isMarked, majorOf, selectedOption, stateAt, withVersion, type EndpointState } from "@/modules/docs/lib/release-view";

describe("version menu", () => {
  it("one entry per major, newest first, Latest on top (like the Next.js docs)", () => {
    const menu = buildVersionMenu(["1.0.0", "2.0.0", "1.4.0", "1.2.1", null, "1.10.0"]);
    expect(menu.map((o) => `${o.title} ${o.label}`)).toEqual(["Latest 2.0.0", "Version 1 1.10.0"]);
    expect(majorOf("v3.1")).toBe("3");
    expect(buildVersionMenu([null])).toEqual([]);
  });

  it("?v= accepts an exact label or a major and falls back to Latest", () => {
    const menu = buildVersionMenu(["1.0.0", "2.0.0"]);
    expect(selectedOption(menu, null)?.title).toBe("Latest");
    expect(selectedOption(menu, "1.0.0")?.title).toBe("Version 1");
    expect(selectedOption(menu, "1")?.title).toBe("Version 1");
    expect(selectedOption(menu, "9.9.9")?.title).toBe("Latest");
    // an exact older version inside a major is kept as is
    const wide = buildVersionMenu(["1.0.0", "1.4.0", "2.0.0"]);
    expect(selectedOption(wide, "1.0.0")).toMatchObject({ title: "Version 1", label: "1.0.0", latest: false });
    expect(selectedOption(wide, "1")).toMatchObject({ title: "Version 1", label: "1.4.0" });
    expect(selectedOption(wide, "2.0.0")).toMatchObject({ title: "Latest", latest: true });
    expect(withVersion("/docs/a/api/v1/g#x", menu[1])).toBe("/docs/a/api/v1/g?v=1.0.0#x");
    expect(withVersion("/docs/a/api/v1/g#x", menu[0])).toBe("/docs/a/api/v1/g#x");
  });
});

describe("stateAt", () => {
  const s = (revision: number, versionLabel: string | null, changeKind: string, current = false): EndpointState<string> => ({ revision, versionLabel, changeKind, breaking: false, current, data: `r${revision}` });
  const history = [s(1, "1.0.0", "INITIAL"), s(2, "1.2.0", "UPDATED"), s(3, "2.0.0", "UPDATED", true)];

  it("picks the newest state not newer than the version read", () => {
    expect(stateAt(history, null)?.data).toBe("r3");
    expect(stateAt(history, "2.0.0")?.data).toBe("r3");
    expect(stateAt(history, "1.4.0")?.data).toBe("r2");
    expect(stateAt(history, "1.0.0")?.data).toBe("r1");
  });

  it("hides endpoints that did not exist yet; legacy states without a label count as the oldest", () => {
    expect(stateAt([s(1, "2.0.0", "NEW", true)], "1.0.0")).toBeNull();
    expect(stateAt([s(1, null, "INITIAL"), s(2, "2.0.0", "UPDATED", true)], "1.0.0")?.data).toBe("r1");
  });

  it("marks changes of the major being read, deprecated / removed always", () => {
    const [latest, v1] = buildVersionMenu(["1.0.0", "2.0.0"]);
    expect(isMarked({ versionLabel: "2.0.0", changeKind: "NEW" }, latest)).toBe(true);
    expect(isMarked({ versionLabel: "2.0.0", changeKind: "UPDATED" }, v1)).toBe(false);
    expect(isMarked({ versionLabel: "1.0.0", changeKind: "INITIAL" }, v1)).toBe(false);
    expect(isMarked({ versionLabel: "1.2.0", changeKind: "REMOVED" }, latest)).toBe(true);
  });
});
