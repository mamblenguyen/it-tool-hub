import "server-only";
import { createClient } from "@supabase/supabase-js";
import { BATTLESHIP_REALTIME_EVENT, type BattleshipRealtimeEvent } from "./types";

/** Sends via Supabase's HTTP Broadcast API and therefore opens no server-side WebSocket. */
export async function broadcastMatchEvent(topic: string, payload: BattleshipRealtimeEvent) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    if (process.env.NODE_ENV === "production") throw new Error("Supabase Realtime is not configured");
    return { sent: false as const, reason: "not_configured" as const };
  }
  const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const response = await supabase.channel(topic, { config: { private: false } }).httpSend(BATTLESHIP_REALTIME_EVENT, payload);
  if (!response.success) throw new Error(`Supabase Broadcast failed (${response.status}): ${response.error}`);
  return { sent: true as const };
}

