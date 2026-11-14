import { requireToolPage } from "@/core/auth/session";
import { BattleshipApp } from "@/modules/battleship/BattleshipApp";

export default async function BattleshipPage() {
  const { user } = await requireToolPage("battleship", "/battleship");
  return <BattleshipApp userId={user.id} playerName={user.name} />;
}

