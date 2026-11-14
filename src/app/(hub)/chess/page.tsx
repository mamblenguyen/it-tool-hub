import { requireToolPage } from "@/core/auth/session";
import { ChessApp } from "@/modules/board-games/components/ChessApp";
export default async function ChessPage(){const{user}=await requireToolPage("chess","/chess");return <ChessApp userId={user.id}/>;}
