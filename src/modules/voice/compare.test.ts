import { describe, expect, it } from "vitest";
import { compareTranscript } from "./compare";

describe("compareTranscript", () => {
  it("is 100% for the same words regardless of case and punctuation", () => {
    const c = compareTranscript("Xin chào, cả nhóm!", "xin chào cả nhóm");
    expect(c.accuracy).toBe(1);
    expect(c.ops.every((o) => o.op === "same")).toBe(true);
  });

  it("counts substitutions, deletions and insertions; tone marks matter", () => {
    const c = compareTranscript("sống trong chiến tranh và hòa bình", "sống trong chiến tránh hòa bình nhé");
    expect(c.refWords).toBe(7);
    expect(c.errors).toBe(3);
    expect(c.ops.filter((o) => o.op !== "same")).toEqual([
      { op: "sub", ref: "tranh", hyp: "tránh" },
      { op: "del", ref: "và" },
      { op: "ins", hyp: "nhé" },
    ]);
    expect(c.accuracy).toBeCloseTo(4 / 7);
  });

  it("handles empty inputs", () => {
    expect(compareTranscript("", "").accuracy).toBe(1);
    expect(compareTranscript("a b", "").accuracy).toBe(0);
  });
});
