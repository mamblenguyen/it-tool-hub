import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/core/auth/session";
import { multiplayerError } from "@/modules/battleship/multiplayer/http";
import { readyMatch, getMatchForUser, requireBattleshipPlayer } from "@/modules/battleship/multiplayer/service";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireBattleshipPlayer();
    const { id } = await params;
    await readyMatch(id, user.id, ((await req.json().catch(() => ({}))) as { board?: unknown }).board);
    return NextResponse.json({ match: await getMatchForUser(id, user.id), serverNow: Date.now() });
  } catch (error) { return multiplayerError(error); }
}
