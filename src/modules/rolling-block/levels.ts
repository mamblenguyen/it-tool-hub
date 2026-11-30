import { keyOf, occupied, roll, solve, type Block, type Direction, type Level, type Tile } from "./engine";

const patterns: Direction[][] = [
  ["right", "right", "down", "right", "down", "down"], ["down", "down", "right", "down", "right", "right"],
  ["right", "down", "right", "right", "up", "right", "down", "down"], ["down", "right", "down", "down", "left", "down", "right", "right"],
  ["right", "right", "down", "left", "down", "right", "right", "down", "down"],
];

function makeLevel(index: number): Level {
  const world = Math.floor(index / 10) + 1;
  const base = patterns[index % patterns.length];
  const path = [...base];
  for (let n = 0; n < Math.floor(index / 5); n++) path.splice(Math.max(1, path.length - 2), 0, n % 2 ? "down" : "right");
  let block: Block = { x: 0, y: 0, orientation: "upright" };
  const cells = new Set(occupied(block).map(([x, y]) => keyOf(x, y)));
  const states: Block[] = [{ ...block }];
  for (const direction of path) { block = roll(block, direction); states.push({ ...block }); occupied(block).forEach(([x, y]) => cells.add(keyOf(x, y))); }
  // Ensure the authored path ends upright; append a roll in the current long-axis direction when needed.
  if (block.orientation !== "upright") {
    const d: Direction = block.orientation === "x" ? "right" : "down";
    path.push(d); block = roll(block, d); states.push({ ...block }); occupied(block).forEach(([x, y]) => cells.add(keyOf(x, y)));
  }
  // Build real platforms around the authored route instead of a one-tile visual ribbon.
  // Early levels are generous; later worlds progressively remove that safety margin.
  const routeCells = [...cells].map((cell) => cell.split(",").map(Number) as [number, number]);
  for (const [x, y] of routeCells) {
    const neighbours: [number, number][] = index < 2
      ? [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]
      : index < 10
        ? [[x + 1, y], [x, y + 1]]
        : (x + y + index) % 2 === 0 ? [[x + 1, y]] : [[x, y + 1]];
    for (const [nx, ny] of neighbours) cells.add(keyOf(nx, ny));
  }
  const tiles: Tile[] = [...cells].map((cell) => { const [x, y] = cell.split(",").map(Number); return { x, y, kind: "normal" }; });
  const goal = tiles.find((t) => t.x === block.x && t.y === block.y)!; goal.kind = "goal";
  if (world >= 4) {
    for (const [x, y] of occupied(states[1])) { const tile = tiles.find((t) => t.x === x && t.y === y); if (tile && tile !== goal) Object.assign(tile, { kind: "switch", target: `bridge-${index}` }); }
    const beforeGoal = states[Math.max(2, states.length - 2)];
    for (const [x, y] of occupied(beforeGoal)) { const tile = tiles.find((t) => t.x === x && t.y === y); if (tile && tile !== goal && tile.kind === "normal") Object.assign(tile, { kind: "bridge", id: `bridge-${index}` }); }
  }
  if (world === 3) {
    const lying = states.filter((item) => item.orientation !== "upright");
    for (const state of lying.filter((_, stateIndex) => stateIndex % 3 === 1)) {
      for (const [x, y] of occupied(state)) {
        const tile = tiles.find((item) => item.x === x && item.y === y);
        if (tile && tile !== goal && tile.kind === "normal") tile.kind = "fragile";
      }
    }
  }
  // Add harmless side islands to make every silhouette distinct and introduce visual mechanics progressively.
  for (let n = 0; n < 1 + (index % 4); n++) {
    const anchor = states[(n * 3 + index) % states.length]; const x = anchor.x + ((index + n) % 2 ? 0 : 1); const y = anchor.y + ((index + n) % 2 ? 1 : 0);
    if (!tiles.some((t) => t.x === x && t.y === y)) tiles.push({ x, y, kind: world >= 3 ? "fragile" : "normal" });
  }
  const draft: Level = { id: index + 1, world, name: ["First Steps", "Skyline", "Glass Path", "Neon Circuit", "The Summit"][world - 1] + ` ${index % 10 + 1}`, tiles, start: { x: 0, y: 0, orientation: "upright" }, par: path.length, hint: path };
  const solution = solve(draft);
  if (!solution) throw new Error(`Generated level ${draft.id} is not solvable`);
  return { ...draft, par: solution.length, hint: solution };
}

export const LEVELS: Level[] = Array.from({ length: 50 }, (_, i) => makeLevel(i));
export const WORLD_NAMES = ["Tutorial", "Basic Challenge", "Fragile World", "Switch World", "Master Challenge"];
