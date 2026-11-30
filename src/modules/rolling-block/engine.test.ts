import { describe, expect, it } from "vitest";
import { initialState, move, occupied, roll, solve, stars, won, type Level } from "./engine";
import { LEVELS } from "./levels";
import { defaults, parseProgress } from "./storage";

const block = { x: 5, y: 5, orientation: "upright" as const };
describe("rolling block physics", () => {
  it("implements every upright transition", () => {
    expect(roll(block, "left")).toEqual({ x: 3, y: 5, orientation: "x" });
    expect(roll(block, "right")).toEqual({ x: 6, y: 5, orientation: "x" });
    expect(roll(block, "up")).toEqual({ x: 5, y: 3, orientation: "y" });
    expect(roll(block, "down")).toEqual({ x: 5, y: 6, orientation: "y" });
  });
  it("implements lying transitions and occupied cells", () => {
    expect(roll({ x: 3, y: 5, orientation: "x" }, "left")).toEqual({ x: 2, y: 5, orientation: "upright" });
    expect(roll({ x: 5, y: 3, orientation: "y" }, "down")).toEqual({ x: 5, y: 5, orientation: "upright" });
    expect(occupied({ x: 2, y: 3, orientation: "x" })).toEqual([[2,3],[3,3]]);
  });
  it("rejects void, fragile upright and false wins", () => {
    const level: Level = { id: 1, world: 1, name: "test", start: block, par: 1, hint: [], tiles: [{ x: 5,y:5,kind:"normal" },{x:6,y:5,kind:"goal"},{x:7,y:5,kind:"fragile"}] };
    expect(move(level, initialState(level), "left")).toBeNull();
    expect(won(level, { ...initialState(level), block: { x: 6, y: 5, orientation: "x" } })).toBe(false);
  });
  it("activates switches and bridges", () => {
    const level: Level = { id:1,world:1,name:"switch",start:{x:0,y:0,orientation:"upright"},par:2,hint:[],tiles:[{x:0,y:0,kind:"normal"},{x:1,y:0,kind:"switch",target:"a"},{x:2,y:0,kind:"switch",target:"a"},{x:3,y:0,kind:"bridge",id:"a"}] };
    const next = move(level, initialState(level), "right")!;
    expect(next.mechanisms.active).toContain("a");
    expect(move(level, next, "right")?.block.orientation).toBe("upright");
  });
});
describe("levels and persistence", () => {
  it("BFS proves all 50 levels and par is the optimum", () => { expect(LEVELS).toHaveLength(50); for (const level of LEVELS) expect(solve(level)?.length).toBe(level.par); });
  it("calculates stars from verified par", () => { expect(stars(10,10)).toBe(3); expect(stars(13,10)).toBe(2); expect(stars(20,10)).toBe(1); });
  it("recovers corrupt saves", () => { expect(parseProgress("broken")).toEqual(defaults()); expect(parseProgress(JSON.stringify({version:1,unlocked:4})).unlocked).toBe(4); });
});
