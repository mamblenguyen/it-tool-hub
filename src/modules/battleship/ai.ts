import { BOARD_SIZE, type Board, type Coordinate, type Difficulty } from "./types";
import { keyOf } from "./engine";

const allCells = () => Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, i) => ({ row: Math.floor(i / BOARD_SIZE), col: i % BOARD_SIZE }));
const available = (board: Board) => allCells().filter((cell) => !board.shots[keyOf(cell)]);
const neighbors = ({ row, col }: Coordinate) => [{ row: row - 1, col }, { row: row + 1, col }, { row, col: col - 1 }, { row, col: col + 1 }]
  .filter((cell) => cell.row >= 0 && cell.row < BOARD_SIZE && cell.col >= 0 && cell.col < BOARD_SIZE);

export function chooseAiShot(board: Board, difficulty: Difficulty, random = Math.random): Coordinate {
  const choices = available(board);
  if (!choices.length) throw new Error("No available shots");
  if (difficulty !== "easy") {
    const unresolvedHits = Object.entries(board.shots).filter(([, shot]) => shot === "hit").map(([key]) => {
      const [row, col] = key.split(":").map(Number); return { row, col };
    });
    const targets = unresolvedHits.flatMap(neighbors).filter((cell) => !board.shots[keyOf(cell)]);
    if (targets.length) return targets[Math.floor(random() * targets.length)];
  }
  const hunt = difficulty === "hard" ? choices.filter((cell) => (cell.row + cell.col) % 2 === 0) : choices;
  const pool = hunt.length ? hunt : choices;
  return pool[Math.floor(random() * pool.length)];
}

