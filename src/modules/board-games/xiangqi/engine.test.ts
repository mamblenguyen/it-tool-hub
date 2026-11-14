import { describe, expect, it } from "vitest";
import { createXiangqiState, isInCheck, legalXiangqiMoves, playXiangqiMove, type XState } from "./engine";

describe("xiangqi engine", () => {
  it("creates the standard 32-piece board", () => expect(createXiangqiState().pieces).toHaveLength(32));
  it("blocks a horse at its leg", () => {
    const state = createXiangqiState(); const horse = state.pieces.find((piece) => piece.id === "red-horse-1")!;
    state.pieces.push({ id: "block-leg", color: "red", type: "pawn", x: 1, y: 8 });
    expect(legalXiangqiMoves(state, horse.id).some((move) => move.to.x === 2 && move.to.y === 7)).toBe(false);
  });
  it("blocks an elephant at its eye", () => {
    const state = createXiangqiState(); const elephant = state.pieces.find((piece) => piece.id === "red-elephant-2")!;
    state.pieces.push({ id: "block", color: "red", type: "pawn", x: 3, y: 8 });
    expect(legalXiangqiMoves(state, elephant.id).some((move) => move.to.x === 4 && move.to.y === 7)).toBe(false);
  });
  it("requires exactly one cannon screen to capture", () => {
    const state: XState = { turn: "red", history: [], halfmoves: 0, pieces: [
      { id: "rg", color: "red", type: "general", x: 4, y: 9 }, { id: "bg", color: "black", type: "general", x: 3, y: 0 },
      { id: "c", color: "red", type: "cannon", x: 0, y: 9 }, { id: "screen", color: "red", type: "pawn", x: 0, y: 5 }, { id: "target", color: "black", type: "rook", x: 0, y: 0 },
    ] };
    expect(legalXiangqiMoves(state, "c").some((move) => move.to.x === 0 && move.to.y === 0)).toBe(true);
  });
  it("allows sideways pawn only after crossing the river", () => {
    const state = createXiangqiState(); const pawn = state.pieces.find((piece) => piece.id === "red-pawn-0")!;
    expect(legalXiangqiMoves(state, pawn.id).some((move) => move.to.x === 1)).toBe(false);
    pawn.y = 4; expect(legalXiangqiMoves(state, pawn.id).some((move) => move.to.x === 1 && move.to.y === 4)).toBe(true);
  });
  it("forbids exposing facing generals", () => {
    const state: XState = { turn: "red", history: [], halfmoves: 0, pieces: [
      { id: "rg", color: "red", type: "general", x: 4, y: 9 }, { id: "bg", color: "black", type: "general", x: 4, y: 0 }, { id: "block", color: "red", type: "rook", x: 4, y: 5 },
    ] };
    expect(legalXiangqiMoves(state, "block").every((move) => move.to.x === 4)).toBe(true);
    expect(isInCheck({ ...state, pieces: state.pieces.filter((piece) => piece.id !== "block") }, "red")).toBe(true);
  });
  it("rejects illegal moves", () => expect(playXiangqiMove(createXiangqiState(), { pieceId: "red-rook-0", from: { x: 0, y: 9 }, to: { x: 0, y: 5 } })).toBeNull());
});
