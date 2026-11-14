import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/core/auth/session";
import { getMatchForUser, readyMatch, requireBattleshipPlayer } from "@/modules/battleship/multiplayer/service";
import { multiplayerError } from "@/modules/battleship/multiplayer/http";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req); const user = await requireBattleshipPlayer(); const { id } = await params; const body = await req.json() as { board?: unknown };
    await readyMatch(id, user.id, body.board); return NextResponse.json({ match: await getMatchForUser(id, user.id) });
  } catch (error) { return multiplayerError(error); }
}

