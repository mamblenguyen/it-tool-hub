export const BOARD_SIZE = 10;

export type Coordinate = { row: number; col: number };
export type Orientation = "horizontal" | "vertical";
export type CellShot = "hit" | "miss" | null;
export type Difficulty = "easy" | "normal" | "hard";

export type Ship = {
  id: string;
  name: string;
  size: number;
  cells: Coordinate[];
  hits: Coordinate[];
};

export type Board = { ships: Ship[]; shots: Record<string, Exclude<CellShot, null>> };
export type ShotResult = { kind: "hit" | "miss" | "sunk"; coordinate: Coordinate; ship?: Ship; board: Board };

export const FLEET = [
  { id: "carrier", name: "Aircraft Carrier", size: 5 },
  { id: "battleship", name: "Battleship", size: 4 },
  { id: "cruiser", name: "Cruiser", size: 3 },
  { id: "submarine", name: "Submarine", size: 3 },
  { id: "destroyer", name: "Destroyer", size: 2 },
] as const;

