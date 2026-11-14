import "server-only";
import { createClient } from "@supabase/supabase-js";

export async function broadcastBoardGame(topic: string, payload: object) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return;
  const api = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const response = await api.channel(topic, { config: { private: false } }).httpSend("game_event", payload);
  if (!response.success) throw new Error(`Realtime broadcast failed: ${response.status}`);
}
