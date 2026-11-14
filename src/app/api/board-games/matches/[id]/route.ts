import { NextResponse } from "next/server";
import { boardGameError } from "@/modules/board-games/multiplayer/http";
import { getBoardGameMatch, requireBoardGamePlayer } from "@/modules/board-games/multiplayer/service";
export const dynamic = "force-dynamic";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) { try { const user = await requireBoardGamePlayer(); const { id } = await params; return NextResponse.json({ match: await getBoardGameMatch(id, user.id) }); } catch (error) { return boardGameError(error); } }
