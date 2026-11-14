import { BOARD_SIZE, FLEET, type Board, type Coordinate, type Orientation, type Ship, type ShotResult } from "./types";

export const keyOf = ({ row, col }: Coordinate) => `${row}:${col}`;
export const sameCell = (a: Coordinate, b: Coordinate) => a.row === b.row && a.col === b.col;
export const createBoard = (): Board => ({ ships: [], shots: {} });

export function shipCells(start: Coordinate, size: number, orientation: Orientation): Coordinate[] {
  return Array.from({ length: size }, (_, i) => ({ row: start.row + (orientation === "vertical" ? i : 0), col: start.col + (orientation === "horizontal" ? i : 0) }));
}

export function canPlace(board: Board, cells: Coordinate[], ignoreId?: string) {
  return cells.every((cell) => cell.row >= 0 && cell.row < BOARD_SIZE && cell.col >= 0 && cell.col < BOARD_SIZE &&
    !board.ships.some((ship) => ship.id !== ignoreId && ship.cells.some((occupied) => sameCell(occupied, cell))));
}

export function placeShip(board: Board, definition: Pick<Ship, "id" | "name" | "size">, start: Coordinate, orientation: Orientation): Board | null {
  const cells = shipCells(start, definition.size, orientation);
  if (!canPlace(board, cells, definition.id)) return null;
  const ship: Ship = { ...definition, cells, hits: [] };
  return { ...board, ships: [...board.ships.filter((item) => item.id !== definition.id), ship] };
}

export function randomFleet(random = Math.random): Board {
  let board = createBoard();
  for (const definition of FLEET) {
    let placed: Board | null = null;
    for (let attempt = 0; attempt < 2_000 && !placed; attempt++) {
      placed = placeShip(board, definition, { row: Math.floor(random() * BOARD_SIZE), col: Math.floor(random() * BOARD_SIZE) }, random() < 0.5 ? "horizontal" : "vertical");
    }
    if (!placed) throw new Error("Could not place fleet");
    board = placed;
  }
  return board;
}

export function fire(board: Board, coordinate: Coordinate): ShotResult | null {
  const key = keyOf(coordinate);
  if (board.shots[key]) return null;
  const target = board.ships.find((ship) => ship.cells.some((cell) => sameCell(cell, coordinate)));
  if (!target) {
    const next = { ...board, shots: { ...board.shots, [key]: "miss" as const } };
    return { kind: "miss", coordinate, board: next };
  }
  const updated = { ...target, hits: [...target.hits, coordinate] };
  const next = { ships: board.ships.map((ship) => ship.id === target.id ? updated : ship), shots: { ...board.shots, [key]: "hit" as const } };
  const sunk = updated.hits.length === updated.size;
  return { kind: sunk ? "sunk" : "hit", coordinate, ship: updated, board: next };
}

export const isSunk = (ship: Ship) => ship.hits.length === ship.size;
export const hasWon = (board: Board) => board.ships.length === FLEET.length && board.ships.every(isSunk);

