export const BOARD_SIZE = 6;
export type Orientation = "horizontal" | "vertical";
export type Block = { id: string; orientation: Orientation; row: number; col: number; length: 2 | 3; isTarget?: boolean };
export type Level = { id: number; chapter: number; name: string; difficulty: "beginner" | "easy" | "medium" | "hard" | "expert"; blocks: Block[]; optimal: number };
export type Move = { blockId: string; from: number; to: number };
export type SolveResult = { moves: Move[]; visited: number };

export const initialState = (level: Pick<Level, "blocks">) => level.blocks.map((b) => b.orientation === "horizontal" ? b.col : b.row);
export const stateKey = (state: readonly number[]) => state.join(",");
export const targetIndex = (level: Pick<Level, "blocks">) => level.blocks.findIndex((b) => b.isTarget);

export function occupancy(level: Pick<Level, "blocks">, state: readonly number[], ignore = -1) {
  const grid = Array.from({ length: BOARD_SIZE }, () => Array<number>(BOARD_SIZE).fill(-1));
  level.blocks.forEach((block, index) => {
    if (index === ignore || (block.isTarget && state[index] >= BOARD_SIZE)) return;
    const start = state[index];
    for (let part = 0; part < block.length; part++) {
      const row = block.orientation === "vertical" ? start + part : block.row;
      const col = block.orientation === "horizontal" ? start + part : block.col;
      if (row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE) grid[row][col] = index;
    }
  });
  return grid;
}

export function validateLevel(level: Pick<Level, "blocks">): string[] {
  const errors: string[] = [];
  const targets = level.blocks.filter((b) => b.isTarget);
  if (targets.length !== 1) errors.push("Level phải có đúng một block mục tiêu");
  const target = targets[0];
  if (target && (target.orientation !== "horizontal" || target.row !== 2 || target.length !== 2)) errors.push("Block mục tiêu phải nằm ngang, dài 2 ô tại hàng thoát");
  const ids = new Set<string>();
  const grid = Array.from({ length: BOARD_SIZE }, () => Array<boolean>(BOARD_SIZE).fill(false));
  for (const block of level.blocks) {
    if (ids.has(block.id)) errors.push(`Trùng id ${block.id}`); ids.add(block.id);
    if (![2, 3].includes(block.length)) errors.push(`${block.id}: chiều dài không hợp lệ`);
    for (let part = 0; part < block.length; part++) {
      const row = block.row + (block.orientation === "vertical" ? part : 0);
      const col = block.col + (block.orientation === "horizontal" ? part : 0);
      if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) errors.push(`${block.id}: vượt biên`);
      else if (grid[row][col]) errors.push(`${block.id}: chồng lấn`); else grid[row][col] = true;
    }
  }
  return errors;
}

export function legalMoves(level: Pick<Level, "blocks">, state: readonly number[]): Move[] {
  const moves: Move[] = [];
  level.blocks.forEach((block, index) => {
    if (block.isTarget && state[index] >= BOARD_SIZE) return;
    const grid = occupancy(level, state, index);
    const from = state[index];
    const fixed = block.orientation === "horizontal" ? block.row : block.col;
    for (let to = from - 1; to >= 0; to--) {
      const row = block.orientation === "horizontal" ? fixed : to;
      const col = block.orientation === "horizontal" ? to : fixed;
      if (grid[row][col] !== -1) break;
      moves.push({ blockId: block.id, from, to });
    }
    const max = BOARD_SIZE - block.length;
    for (let to = from + 1; to <= max; to++) {
      const edge = to + block.length - 1;
      const row = block.orientation === "horizontal" ? fixed : edge;
      const col = block.orientation === "horizontal" ? edge : fixed;
      if (grid[row][col] !== -1) break;
      moves.push({ blockId: block.id, from, to });
    }
    if (block.isTarget) {
      let clear = true;
      for (let col = from + block.length; col < BOARD_SIZE; col++) if (grid[block.row][col] !== -1) clear = false;
      if (clear) moves.push({ blockId: block.id, from, to: BOARD_SIZE });
    }
  });
  return moves;
}

export function applyMove(level: Pick<Level, "blocks">, state: readonly number[], move: Move): number[] | null {
  const index = level.blocks.findIndex((b) => b.id === move.blockId);
  if (index < 0 || state[index] !== move.from || !legalMoves(level, state).some((m) => m.blockId === move.blockId && m.to === move.to)) return null;
  const next = [...state]; next[index] = move.to; return next;
}
export function isWon(level: Pick<Level, "blocks">, state: readonly number[]) { const index = targetIndex(level); return index >= 0 && state[index] >= BOARD_SIZE; }

const solveCache = new Map<string, SolveResult | null>();
export function solve(level: Pick<Level, "blocks">, start = initialState(level), limit = 120_000): SolveResult | null {
  const cacheKey = `${level.blocks.map((b) => `${b.orientation[0]}${b.row}${b.col}${b.length}${b.isTarget?1:0}`).join("|")}:${stateKey(start)}`;
  if (solveCache.has(cacheKey)) return solveCache.get(cacheKey)!;
  const queue: { state: number[]; moves: Move[] }[] = [{ state: [...start], moves: [] }];
  const seen = new Set([stateKey(start)]);
  for (let cursor = 0; cursor < queue.length && seen.size <= limit; cursor++) {
    const item = queue[cursor];
    if (isWon(level, item.state)) { const result = { moves: item.moves, visited: seen.size }; solveCache.set(cacheKey, result); return result; }
    for (const move of legalMoves(level, item.state)) {
      const next = [...item.state]; next[level.blocks.findIndex((b) => b.id === move.blockId)] = move.to;
      const key = stateKey(next); if (seen.has(key)) continue; seen.add(key); queue.push({ state: next, moves: [...item.moves, move] });
    }
  }
  solveCache.set(cacheKey, null); return null;
}

export function stars(moves: number, optimal: number) { return moves <= optimal ? 3 : moves <= optimal + Math.max(2, Math.ceil(optimal * .35)) ? 2 : 1; }
