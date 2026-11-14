import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/core/auth/session";
import { boardGameError } from "@/modules/board-games/multiplayer/http";
import { getBoardGameMatch, requireBoardGamePlayer, sendBoardGameMessage } from "@/modules/board-games/multiplayer/service";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){try{assertSameOrigin(req);const user=await requireBoardGamePlayer(),{id}=await params;await sendBoardGameMessage(id,user.id,await req.json());return NextResponse.json({match:await getBoardGameMatch(id,user.id)});}catch(error){return boardGameError(error);}}
