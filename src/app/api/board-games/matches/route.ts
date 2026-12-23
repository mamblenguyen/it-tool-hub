import { NextResponse, type NextRequest } from "next/server";
import type { BoardGameKind } from "@/generated/prisma/client";
import { assertSameOrigin } from "@/core/auth/session";
import { boardGameError } from "@/modules/board-games/multiplayer/http";
import { createBoardGameMatch, currentBoardGameMatch, getBoardGameMatch, joinBoardGameMatch, requireBoardGamePlayer } from "@/modules/board-games/multiplayer/service";

export const dynamic = "force-dynamic";
const isKind = (kind: unknown): kind is BoardGameKind => kind === "CHESS" || kind === "XIANGQI";
const invalid = () => NextResponse.json({ error: "Loại game không hợp lệ" }, { status: 400 });

export async function GET(req: NextRequest) {
  try {
    const kind = req.nextUrl.searchParams.get("kind");
    if (!isKind(kind)) return invalid();
    const user = await requireBoardGamePlayer(kind);
    return NextResponse.json({ match: await currentBoardGameMatch(user.id, kind), serverNow: Date.now() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return boardGameError(error); }
}

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const body = await req.json().catch(() => ({})) as { action?: string; kind?: unknown; code?: string };
    if (!isKind(body.kind)) return invalid();
    const user = await requireBoardGamePlayer(body.kind);
    const match = body.action === "join" ? await joinBoardGameMatch(user.id, body.kind, String(body.code ?? "")) : await createBoardGameMatch(user.id, body.kind);
    return NextResponse.json({ match: await getBoardGameMatch(match.id, user.id), serverNow: Date.now() }, { status: body.action === "join" ? 200 : 201 });
  } catch (error) { return boardGameError(error); }
}
