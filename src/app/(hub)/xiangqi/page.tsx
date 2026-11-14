import { requireToolPage } from "@/core/auth/session";
import { XiangqiApp } from "@/modules/board-games/components/XiangqiApp";
export default async function XiangqiPage(){const{user}=await requireToolPage("xiangqi","/xiangqi");return <XiangqiApp userId={user.id}/>;}
