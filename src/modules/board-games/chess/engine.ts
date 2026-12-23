import { Chess, type Move, type Square } from "chess.js";
import type { Difficulty, GameMove } from "../shared";

export const CHESS_START_FEN = new Chess().fen();
const VALUES: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20_000 };

export function chessFrom(fen = CHESS_START_FEN) { return new Chess(fen); }
export function legalChessMoves(fen: string, square?: string) {
  const game = chessFrom(fen);
  return game.moves(square ? { square: square as Square, verbose: true } : { verbose: true });
}
export function playChessMove(fen: string, move: GameMove) {
  try {
    if (!move || !/^[a-h][1-8]$/.test(move.from) || !/^[a-h][1-8]$/.test(move.to) || (move.promotion && !["q", "r", "b", "n"].includes(move.promotion))) return null;
    const game = chessFrom(fen);
    const result = game.move({ from: move.from, to: move.to, promotion: move.promotion ?? "q" });
    return { fen: game.fen(), move: result.san, status: chessStatus(game) };
  } catch { return null; }
}
/** Thế cờ để so lặp lại: quân, lượt đi, quyền nhập thành, bắt tốt qua đường (không tính số đếm nước). */
export const chessPositionKey = (fen: string) => fen.split(" ").slice(0, 4).join(" ");
/** Một bên chỉ còn vua thì không thể thắng, kể cả khi đối phương hết giờ. */
export const hasMatingMaterial = (fen: string, color: "w" | "b") => chessFrom(fen).board().some((row) => row.some((p) => p?.color === color && p.type !== "k"));

export function chessStatus(game: Chess) {
  if (game.isCheckmate()) return { over: true, reason: "checkmate", winner: game.turn() === "w" ? "black" : "white" } as const;
  if (game.isStalemate()) return { over: true, reason: "stalemate", winner: null } as const;
  if (game.isThreefoldRepetition()) return { over: true, reason: "threefold-repetition", winner: null } as const;
  if (game.isInsufficientMaterial()) return { over: true, reason: "insufficient-material", winner: null } as const;
  if (game.isDraw()) return { over: true, reason: "fifty-move-or-draw", winner: null } as const;
  return { over: false, reason: game.inCheck() ? "check" : "playing", winner: null } as const;
}
function evaluate(game: Chess) {
  let score = 0;
  for (const row of game.board()) for (const piece of row) if (piece) score += (piece.color === "w" ? 1 : -1) * VALUES[piece.type];
  if (game.isCheckmate()) return game.turn() === "w" ? -999_999 : 999_999;
  return score;
}
function search(game: Chess, depth: number, alpha: number, beta: number): number {
  if (!depth || game.isGameOver()) return evaluate(game);
  const maximizing = game.turn() === "w"; let best = maximizing ? -Infinity : Infinity;
  for (const move of game.moves({ verbose: true })) {
    game.move(move); const value = search(game, depth - 1, alpha, beta); game.undo();
    if (maximizing) { best = Math.max(best, value); alpha = Math.max(alpha, value); } else { best = Math.min(best, value); beta = Math.min(beta, value); }
    if (beta <= alpha) break;
  }
  return best;
}
export function chooseChessAiMove(fen: string, difficulty: Difficulty): Move {
  const game = chessFrom(fen); const moves = game.moves({ verbose: true });
  if (!moves.length) throw new Error("No legal moves");
  if (difficulty === "beginner") return moves[Math.floor(Math.random() * moves.length)];
  const depth = difficulty === "easy" ? 1 : difficulty === "medium" ? 2 : difficulty === "hard" ? 3 : 3;
  const maximizing = game.turn() === "w"; const scored = moves.map((move) => { game.move(move); const score = search(game, depth - 1, -Infinity, Infinity); game.undo(); return { move, score }; });
  scored.sort((a, b) => maximizing ? b.score - a.score : a.score - b.score);
  const pool = difficulty === "easy" ? scored.slice(0, Math.min(4, scored.length)) : difficulty === "medium" ? scored.slice(0, Math.min(2, scored.length)) : scored.slice(0, 1);
  return pool[Math.floor(Math.random() * pool.length)].move;
}

