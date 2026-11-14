import { afterEach, describe, expect, it } from "vitest";
import { broadcastMatchEvent } from "./server";

describe("Battleship Supabase realtime adapter", () => {
  const previous = process.env.NODE_ENV;
  afterEach(() => { Object.assign(process.env, { NODE_ENV: previous }); });

  it("is safely disabled locally when credentials are absent", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    Object.assign(process.env, { NODE_ENV: "test" });
    await expect(broadcastMatchEvent("match:test", { type: "state_invalidated", matchId: "test", version: 1 })).resolves.toEqual({ sent: false, reason: "not_configured" });
  });
});

