import type { Coord, Difficulty } from "../shared";

export type XColor = "red" | "black";
export type XType = "general" | "advisor" | "elephant" | "horse" | "rook" | "cannon" | "pawn";
export type XPiece = { id: string; color: XColor; type: XType; x: number; y: number };
export type XState = { pieces: XPiece[]; turn: XColor; history: string[]; halfmoves: number };
export type XMove = { pieceId: string; from: Coord; to: Coord; captureId?: string };
const VALUES: Record<XType, number> = { general: 10_000, rook: 900, cannon: 450, horse: 400, elephant: 200, advisor: 200, pawn: 100 };
const back: XType[] = ["rook", "horse", "elephant", "advisor", "general", "advisor", "elephant", "horse", "rook"];

export function createXiangqiState(): XState {
  const pieces: XPiece[] = [];
  for (const color of ["black", "red"] as const) {
    const y = color === "black" ? 0 : 9; back.forEach((type, x) => pieces.push({ id: `${color}-${type}-${x}`, color, type, x, y }));
    for (const x of [1, 7]) pieces.push({ id: `${color}-cannon-${x}`, color, type: "cannon", x, y: color === "black" ? 2 : 7 });
    for (const x of [0, 2, 4, 6, 8]) pieces.push({ id: `${color}-pawn-${x}`, color, type: "pawn", x, y: color === "black" ? 3 : 6 });
  }
  const state: XState = { pieces, turn: "red", history: [], halfmoves: 0 }; state.history.push(positionKey(state)); return state;
}
const at = (state: XState, x: number, y: number) => state.pieces.find((piece) => piece.x === x && piece.y === y);
const inside = (x: number, y: number) => x >= 0 && x < 9 && y >= 0 && y < 10;
const palace = (color: XColor, x: number, y: number) => x >= 3 && x <= 5 && (color === "red" ? y >= 7 && y <= 9 : y >= 0 && y <= 2);
const crossed = (color: XColor, y: number) => color === "red" ? y <= 4 : y >= 5;
const clearLine = (state: XState, from: Coord, to: Coord) => {
  const dx = Math.sign(to.x - from.x), dy = Math.sign(to.y - from.y); let count = 0;
  for (let x = from.x + dx, y = from.y + dy; x !== to.x || y !== to.y; x += dx, y += dy) if (at(state, x, y)) count++;
  return count;
};
function pseudo(state: XState, piece: XPiece, target: Coord, attack = false) {
  if (!inside(target.x, target.y)) return false; const own = at(state, target.x, target.y); if (own?.color === piece.color) return false;
  const dx = target.x - piece.x, dy = target.y - piece.y, ax = Math.abs(dx), ay = Math.abs(dy);
  if (piece.type === "general") {
    if (ax === 0 && own?.type === "general") return clearLine(state, piece, target) === 0;
    return palace(piece.color, target.x, target.y) && ax + ay === 1;
  }
  if (piece.type === "advisor") return palace(piece.color, target.x, target.y) && ax === 1 && ay === 1;
  if (piece.type === "elephant") return ax === 2 && ay === 2 && (piece.color === "red" ? target.y >= 5 : target.y <= 4) && !at(state, piece.x + dx / 2, piece.y + dy / 2);
  if (piece.type === "horse") return ((ax === 2 && ay === 1 && !at(state, piece.x + Math.sign(dx), piece.y)) || (ax === 1 && ay === 2 && !at(state, piece.x, piece.y + Math.sign(dy))));
  if (piece.type === "rook") return (dx === 0 || dy === 0) && clearLine(state, piece, target) === 0;
  if (piece.type === "cannon") { if (dx !== 0 && dy !== 0) return false; const screens = clearLine(state, piece, target); return own || attack ? screens === 1 : screens === 0; }
  const forward = piece.color === "red" ? -1 : 1;
  return (dx === 0 && dy === forward) || (crossed(piece.color, piece.y) && ay === 0 && ax === 1);
}
function applyUnchecked(state: XState, move: XMove): XState {
  const captured = at(state, move.to.x, move.to.y);
  return { pieces: state.pieces.filter((piece) => piece.id !== captured?.id).map((piece) => piece.id === move.pieceId ? { ...piece, ...move.to } : piece), turn: state.turn === "red" ? "black" : "red", history: [...state.history], halfmoves: captured ? 0 : state.halfmoves + 1 };
}
export function isInCheck(state: XState, color: XColor) {
  const general = state.pieces.find((piece) => piece.color === color && piece.type === "general"); if (!general) return true;
  return state.pieces.some((piece) => piece.color !== color && pseudo(state, piece, general, true));
}
export function legalXiangqiMoves(state: XState, pieceId?: string): XMove[] {
  const result: XMove[] = [];
  for (const piece of state.pieces) {
    if (piece.color !== state.turn || (pieceId && piece.id !== pieceId)) continue;
    for (let y = 0; y < 10; y++) for (let x = 0; x < 9; x++) if (pseudo(state, piece, { x, y })) {
      const captured = at(state, x, y); const move = { pieceId: piece.id, from: { x: piece.x, y: piece.y }, to: { x, y }, captureId: captured?.id };
      if (!isInCheck(applyUnchecked(state, move), piece.color)) result.push(move);
    }
  }
  return result;
}
export function playXiangqiMove(state: XState, move: XMove) {
  if (!move || typeof move.pieceId !== "string" || !Number.isInteger(move.to?.x) || !Number.isInteger(move.to?.y)) return null;
  const legal = legalXiangqiMoves(state, move.pieceId).find((candidate) => candidate.to.x === move.to.x && candidate.to.y === move.to.y); if (!legal) return null;
  const next = applyUnchecked(state, legal); const key = positionKey(next); next.history.push(key);
  return { state: next, move: legal, status: xiangqiStatus(next) };
}
export function xiangqiStatus(state: XState) {
  const moves = legalXiangqiMoves(state); const repetitions = state.history.filter((item) => item === positionKey(state)).length;
  if (repetitions >= 3 || state.halfmoves >= 120) return { over: true, reason: "draw", winner: null } as const;
  if (!moves.length) return { over: true, reason: isInCheck(state, state.turn) ? "checkmate" : "no-legal-moves", winner: state.turn === "red" ? "black" : "red" } as const;
  return { over: false, reason: isInCheck(state, state.turn) ? "check" : "playing", winner: null } as const;
}
export function positionKey(state: XState) { return `${state.turn}|${[...state.pieces].sort((a, b) => a.id.localeCompare(b.id)).map((piece) => `${piece.id}:${piece.x},${piece.y}`).join(";")}`; }
function evaluate(state: XState) { return state.pieces.reduce((sum, piece) => sum + (piece.color === "red" ? 1 : -1) * (VALUES[piece.type] + (piece.type === "pawn" && crossed(piece.color, piece.y) ? 30 : 0)), 0); }
function minimax(state: XState, depth: number, alpha: number, beta: number): number {
  const moves = legalXiangqiMoves(state); if (!depth || !moves.length) return evaluate(state); const max = state.turn === "red"; let best = max ? -Infinity : Infinity;
  for (const move of moves) { const value = minimax(applyUnchecked(state, move), depth - 1, alpha, beta); if (max) { best = Math.max(best, value); alpha = Math.max(alpha, value); } else { best = Math.min(best, value); beta = Math.min(beta, value); } if (beta <= alpha) break; }
  return best;
}
export function chooseXiangqiAiMove(state: XState, difficulty: Difficulty) {
  const moves = legalXiangqiMoves(state); if (!moves.length) throw new Error("No legal moves"); if (difficulty === "beginner") return moves[Math.floor(Math.random() * moves.length)];
  const depth = difficulty === "easy" ? 1 : difficulty === "medium" ? 2 : difficulty === "hard" ? 3 : 3; const max = state.turn === "red";
  const scored = moves.map((move) => ({ move, score: minimax(applyUnchecked(state, move), depth - 1, -Infinity, Infinity) })).sort((a, b) => max ? b.score - a.score : a.score - b.score);
  const pool = difficulty === "easy" ? scored.slice(0, 5) : difficulty === "medium" ? scored.slice(0, 2) : scored.slice(0, 1); return pool[Math.floor(Math.random() * pool.length)].move;
}
