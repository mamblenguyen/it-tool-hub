import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/core/auth/session";
import { createMatch, getMatchForUser, joinMatch, requireBattleshipPlayer } from "@/modules/battleship/multiplayer/service";
import { multiplayerError } from "@/modules/battleship/multiplayer/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req); const user = await requireBattleshipPlayer();
    const body = await req.json().catch(() => ({})) as { action?: string; code?: string };
    const raw = body.action === "join" ? await joinMatch(user.id, body.code ?? "") : await createMatch(user.id);
    return NextResponse.json({ match: await getMatchForUser(raw.id, user.id) }, { status: body.action === "join" ? 200 : 201 });
  } catch (error) { return multiplayerError(error); }
}

