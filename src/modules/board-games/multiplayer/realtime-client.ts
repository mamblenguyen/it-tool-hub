"use client";

import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
function supabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export function subscribeBoardGame(topic: string, refresh: () => void) {
  const api = supabase();
  if (!api) return () => undefined;
  let channel: RealtimeChannel | null = api.channel(topic, { config: { private: false } })
    .on("broadcast", { event: "game_event" }, refresh).subscribe();
  return () => { if (channel) void api.removeChannel(channel); channel = null; };
}
