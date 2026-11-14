"use client";

import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { BATTLESHIP_REALTIME_EVENT, type BattleshipRealtimeEvent } from "./types";

let client: SupabaseClient | null = null;

function getClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

/**
 * The topic must be an unguessable capability returned by our authenticated API.
 * Broadcasts contain only sanitized events; clients refetch authoritative match state from Next.js.
 */
export function subscribeToMatch(topic: string, onEvent: (event: BattleshipRealtimeEvent) => void, onStatus?: (status: string) => void) {
  const supabase = getClient();
  if (!supabase) {
    onStatus?.("DISABLED");
    return () => undefined;
  }
  let channel: RealtimeChannel | null = supabase
    .channel(topic, { config: { private: false, broadcast: { self: false } } })
    .on("broadcast", { event: BATTLESHIP_REALTIME_EVENT }, ({ payload }) => onEvent(payload as BattleshipRealtimeEvent))
    .subscribe((status) => onStatus?.(status));

  return () => {
    if (channel) void supabase.removeChannel(channel);
    channel = null;
  };
}

export function isSupabaseRealtimeConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

