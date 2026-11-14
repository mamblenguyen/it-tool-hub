import { describe, expect, it } from "vitest";
import { chooseAiShot } from "./ai";
import { canPlace, createBoard, fire, hasWon, keyOf, placeShip, randomFleet, shipCells } from "./engine";
import { BOARD_SIZE, FLEET } from "./types";

describe("Battleship engine", () => {
  it("creates a 10x10 coordinate space and standard 17-cell fleet", () => {
    expect(BOARD_SIZE).toBe(10); expect(FLEET).toHaveLength(5); expect(FLEET.reduce((n, s) => n + s.size, 0)).toBe(17);
  });
  it("places horizontal and vertical ships and rejects overflow/overlap", () => {
    let board = placeShip(createBoard(), FLEET[4], { row: 0, col: 0 }, "horizontal")!;
    expect(board.ships[0].cells).toEqual(shipCells({ row: 0, col: 0 }, 2, "horizontal"));
    board = placeShip(board, FLEET[2], { row: 1, col: 1 }, "vertical")!;
    expect(board.ships[1].cells.at(-1)).toEqual({ row: 3, col: 1 });
    expect(placeShip(board, FLEET[0], { row: 9, col: 9 }, "horizontal")).toBeNull();
    expect(canPlace(board, [{ row: 0, col: 0 }])).toBe(false);
  });
  it("randomly places five non-overlapping ships", () => {
    const board = randomFleet(); const cells = board.ships.flatMap((s) => s.cells.map(keyOf));
    expect(board.ships).toHaveLength(5); expect(new Set(cells).size).toBe(17);
  });
  it("resolves miss, hit, duplicate and sunk shots", () => {
    const board = placeShip(createBoard(), FLEET[4], { row: 0, col: 0 }, "horizontal")!;
    const miss = fire(board, { row: 9, col: 9 })!; expect(miss.kind).toBe("miss");
    const hit = fire(miss.board, { row: 0, col: 0 })!; expect(hit.kind).toBe("hit");
    expect(fire(hit.board, { row: 0, col: 0 })).toBeNull();
    const sunk = fire(hit.board, { row: 0, col: 1 })!; expect(sunk.kind).toBe("sunk");
  });
  it("only wins after every fleet cell is hit", () => {
    let board = randomFleet(); expect(hasWon(board)).toBe(false);
    for (const cell of board.ships.flatMap((ship) => ship.cells)) board = fire(board, cell)!.board;
    expect(hasWon(board)).toBe(true);
  });
  it.each(["easy", "normal", "hard"] as const)("%s AI never repeats a shot", (level) => {
    let board = randomFleet();
    for (let i = 0; i < 30; i++) { const shot = chooseAiShot(board, level); expect(board.shots[keyOf(shot)]).toBeUndefined(); board = fire(board, shot)!.board; }
  });
});
