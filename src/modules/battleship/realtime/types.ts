export type BattleshipRealtimeEvent =
  | { type: "player_joined"; matchId: string; version: number }
  | { type: "player_ready"; matchId: string; version: number }
  | { type: "shot_resolved"; matchId: string; version: number; coordinate: string; result: "hit" | "miss" | "sunk" }
  | { type: "turn_changed"; matchId: string; version: number }
  | { type: "match_finished"; matchId: string; version: number }
  | { type: "state_invalidated"; matchId: string; version: number };

export const BATTLESHIP_REALTIME_EVENT = "match_event";

