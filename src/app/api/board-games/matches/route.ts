import { NextResponse } from "next/server";
import type { BoardGameKind } from "@/generated/prisma/client";
import { assertSameOrigin } from "@/core/auth/session";
import { boardGameError } from "@/modules/board-games/multiplayer/http";
import { createBoardGameMatch, getBoardGameMatch, joinBoardGameMatch, requireBoardGamePlayer } from "@/modules/board-games/multiplayer/service";
export const dynamic = "force-dynamic";
export async function POST(req: Request) { try {
  assertSameOrigin(req); const body = await req.json().catch(() => ({})) as { action?: string; kind?: BoardGameKind; code?: string };
  if (body.kind !== "CHESS" && body.kind !== "XIANGQI") return NextResponse.json({ error: "Loại game không hợp lệ" }, { status: 400 });
  const user = await requireBoardGamePlayer(body.kind); const match = body.action === "join" ? await joinBoardGameMatch(user.id, body.kind, body.code ?? "") : await createBoardGameMatch(user.id, body.kind);
  return NextResponse.json({ match: await getBoardGameMatch(match.id, user.id) }, { status: body.action === "join" ? 200 : 201 });
} catch (error) { return boardGameError(error); } }
