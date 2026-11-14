import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/core/auth/session";
import { multiplayerError } from "@/modules/battleship/multiplayer/http";
import { getMatchForUser, requireBattleshipPlayer, sendBattleshipMessage } from "@/modules/battleship/multiplayer/service";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){try{assertSameOrigin(req);const user=await requireBattleshipPlayer(),{id}=await params;await sendBattleshipMessage(id,user.id,await req.json());return NextResponse.json({match:await getMatchForUser(id,user.id)});}catch(error){return multiplayerError(error);}}
