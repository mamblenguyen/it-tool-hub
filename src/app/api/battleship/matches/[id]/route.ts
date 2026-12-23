import { NextResponse } from "next/server";
import { getMatchForUser, requireBattleshipPlayer } from "@/modules/battleship/multiplayer/service";
import { multiplayerError } from "@/modules/battleship/multiplayer/http";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireBattleshipPlayer();
    return NextResponse.json({ match: await getMatchForUser((await params).id, user.id), serverNow: Date.now() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return multiplayerError(error); }
}
