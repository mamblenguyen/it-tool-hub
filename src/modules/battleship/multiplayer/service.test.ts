import { describe, expect, it } from "vitest";
import { randomFleet } from "../engine";
import { validateFleet } from "./service";

describe("Battleship multiplayer fleet validation", () => {
  it("accepts and normalizes a valid standard fleet", () => {
    const board = validateFleet(randomFleet());
    expect(board.ships).toHaveLength(5);
    expect(board.ships.flatMap((ship) => ship.cells)).toHaveLength(17);
    expect(board.ships.every((ship) => ship.hits.length === 0)).toBe(true);
  });

  it("rejects overlapping and tampered fleets", () => {
    const board = randomFleet();
    board.ships[1].cells[0] = { ...board.ships[0].cells[0] };
    expect(() => validateFleet(board)).toThrow();
  });

  it("removes client-supplied hits and shots", () => {
    const board = randomFleet();
    board.ships[0].hits = [...board.ships[0].cells];
    board.shots["0:0"] = "hit";
    const normalized = validateFleet(board);
    expect(normalized.shots).toEqual({});
    expect(normalized.ships[0].hits).toEqual([]);
  });
});
