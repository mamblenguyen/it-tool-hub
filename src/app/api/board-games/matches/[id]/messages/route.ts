import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/core/auth/session";
import { boardGameError } from "@/modules/board-games/multiplayer/http";
import { sendBoardGameMessage, getBoardGameMatch, requireBoardGamePlayer } from "@/modules/board-games/multiplayer/service";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireBoardGamePlayer();
    const { id } = await params;
    await sendBoardGameMessage(id, user.id, await req.json().catch(() => ({})));
    return NextResponse.json({ match: await getBoardGameMatch(id, user.id), serverNow: Date.now() });
  } catch (error) { return boardGameError(error); }
}
