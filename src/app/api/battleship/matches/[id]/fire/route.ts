import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/core/auth/session";
import { fireMatch, getMatchForUser, requireBattleshipPlayer } from "@/modules/battleship/multiplayer/service";
import { multiplayerError } from "@/modules/battleship/multiplayer/http";
import type { Coordinate } from "@/modules/battleship/types";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req); const user = await requireBattleshipPlayer(); const { id } = await params; const body = await req.json() as { coordinate?: Coordinate };
    await fireMatch(id, user.id, body.coordinate as Coordinate); return NextResponse.json({ match: await getMatchForUser(id, user.id) });
  } catch (error) { return multiplayerError(error); }
}
