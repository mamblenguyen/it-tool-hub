import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/core/auth/session";
import { multiplayerError } from "@/modules/battleship/multiplayer/http";
import { sendBattleshipMessage, getMatchForUser, requireBattleshipPlayer } from "@/modules/battleship/multiplayer/service";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireBattleshipPlayer();
    const { id } = await params;
    await sendBattleshipMessage(id, user.id, await req.json().catch(() => ({})));
    return NextResponse.json({ match: await getMatchForUser(id, user.id), serverNow: Date.now() });
  } catch (error) { return multiplayerError(error); }
}
