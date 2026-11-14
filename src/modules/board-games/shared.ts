export type GameKind = "CHESS" | "XIANGQI";
export type Difficulty = "beginner" | "easy" | "medium" | "hard" | "expert";
export type Coord = { x: number; y: number };
export type GameMove = { from: string; to: string; promotion?: string };
export const DIFFICULTIES: Difficulty[] = ["beginner", "easy", "medium", "hard", "expert"];

