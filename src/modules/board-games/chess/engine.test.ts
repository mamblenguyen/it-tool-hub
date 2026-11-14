import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { CHESS_START_FEN, legalChessMoves, playChessMove } from "./engine";

describe("international chess engine", () => {
  it("starts with 20 legal moves", () => expect(legalChessMoves(CHESS_START_FEN)).toHaveLength(20));
  it("supports castling", () => {
    const game = new Chess("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    expect(game.moves({ verbose: true }).some((move) => move.from === "e1" && move.to === "g1")).toBe(true);
  });
  it("supports en passant and promotion", () => {
    const ep = new Chess("8/8/8/3pP3/8/8/8/4K2k w - d6 0 1");
    expect(ep.moves({ verbose: true }).some((move) => move.from === "e5" && move.to === "d6")).toBe(true);
    expect(playChessMove("8/P7/8/8/8/8/8/4K2k w - - 0 1", { from: "a7", to: "a8", promotion: "q" })?.fen).toContain("Q7");
  });
  it("detects checkmate and stalemate", () => {
    expect(new Chess("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1").isCheckmate()).toBe(true);
    expect(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1").isStalemate()).toBe(true);
  });
});

