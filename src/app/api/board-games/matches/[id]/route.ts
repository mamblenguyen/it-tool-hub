import { NextResponse } from "next/server";
import { boardGameError } from "@/modules/board-games/multiplayer/http";
import { getBoardGameMatch, requireBoardGamePlayer } from "@/modules/board-games/multiplayer/service";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireBoardGamePlayer();
    return NextResponse.json({ match: await getBoardGameMatch((await params).id, user.id), serverNow: Date.now() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return boardGameError(error); }
}
