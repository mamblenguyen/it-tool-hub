export type Orientation = "upright" | "x" | "y";
export type Direction = "left" | "right" | "up" | "down";
export type Block = { x: number; y: number; orientation: Orientation };
export type TileKind = "normal" | "goal" | "fragile" | "switch" | "bridge" | "teleport";
export type Tile = { x: number; y: number; kind: TileKind; id?: string; target?: string };
export type Level = { id: number; world: number; name: string; tiles: Tile[]; start: Block; par: number; hint: Direction[] };
export type Mechanisms = { active: string[]; broken: string[] };
export type GameState = { block: Block; mechanisms: Mechanisms };

export const directions: Direction[] = ["left", "right", "up", "down"];
export const keyOf = (x: number, y: number) => `${x},${y}`;
export const stateKey = (state: GameState) => `${state.block.x},${state.block.y},${state.block.orientation}|${[...state.mechanisms.active].sort()}|${[...state.mechanisms.broken].sort()}`;

export function occupied(block: Block): [number, number][] {
  if (block.orientation === "x") return [[block.x, block.y], [block.x + 1, block.y]];
  if (block.orientation === "y") return [[block.x, block.y], [block.x, block.y + 1]];
  return [[block.x, block.y]];
}

export function roll(b: Block, d: Direction): Block {
  if (b.orientation === "upright") {
    if (d === "left") return { x: b.x - 2, y: b.y, orientation: "x" };
    if (d === "right") return { x: b.x + 1, y: b.y, orientation: "x" };
    if (d === "up") return { x: b.x, y: b.y - 2, orientation: "y" };
    return { x: b.x, y: b.y + 1, orientation: "y" };
  }
  if (b.orientation === "x") {
    if (d === "left") return { x: b.x - 1, y: b.y, orientation: "upright" };
    if (d === "right") return { x: b.x + 2, y: b.y, orientation: "upright" };
    return { x: b.x, y: b.y + (d === "up" ? -1 : 1), orientation: "x" };
  }
  if (d === "up") return { x: b.x, y: b.y - 1, orientation: "upright" };
  if (d === "down") return { x: b.x, y: b.y + 2, orientation: "upright" };
  return { x: b.x + (d === "left" ? -1 : 1), y: b.y, orientation: "y" };
}

const tileMap = (level: Level) => new Map(level.tiles.map((t) => [keyOf(t.x, t.y), t]));
export function move(level: Level, state: GameState, direction: Direction): GameState | null {
  let block = roll(state.block, direction);
  const map = tileMap(level);
  const usable = (x: number, y: number) => {
    const tile = map.get(keyOf(x, y));
    return !!tile && !state.mechanisms.broken.includes(keyOf(x, y)) && (tile.kind !== "bridge" || !!tile.id && state.mechanisms.active.includes(tile.id));
  };
  if (!occupied(block).every(([x, y]) => usable(x, y))) return null;
  const mechanisms: Mechanisms = { active: [...state.mechanisms.active], broken: [...state.mechanisms.broken] };
  const under = occupied(block).map(([x, y]) => map.get(keyOf(x, y))!);
  for (const tile of under) if (tile.kind === "switch" && tile.target && !mechanisms.active.includes(tile.target)) mechanisms.active.push(tile.target);
  if (block.orientation === "upright") {
    const tile = under[0];
    if (tile.kind === "fragile") return null;
    if (tile.kind === "teleport" && tile.target) {
      const target = level.tiles.find((t) => t.kind === "teleport" && t.id === tile.target);
      if (target) block = { x: target.x, y: target.y, orientation: "upright" };
    }
  }
  return { block, mechanisms };
}

export function won(level: Level, state: GameState) {
  if (state.block.orientation !== "upright") return false;
  return tileMap(level).get(keyOf(state.block.x, state.block.y))?.kind === "goal";
}
export const initialState = (level: Level): GameState => ({ block: { ...level.start }, mechanisms: { active: [], broken: [] } });

export function solve(level: Level, start = initialState(level), max = 30000): Direction[] | null {
  const queue: { state: GameState; path: Direction[] }[] = [{ state: start, path: [] }];
  const seen = new Set([stateKey(start)]);
  while (queue.length && seen.size <= max) {
    const item = queue.shift()!;
    if (won(level, item.state)) return item.path;
    for (const direction of directions) {
      const next = move(level, item.state, direction);
      if (!next) continue;
      const key = stateKey(next);
      if (!seen.has(key)) { seen.add(key); queue.push({ state: next, path: [...item.path, direction] }); }
    }
  }
  return null;
}

export function stars(moves: number, par: number) { return moves <= par ? 3 : moves <= Math.ceil(par * 1.35) ? 2 : 1; }
