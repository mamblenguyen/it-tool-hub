import { matchStream } from "@/core/realtime/stream";
import { battleshipSnapshot, battleshipVersion, requireBattleshipPlayer } from "@/modules/battleship/multiplayer/service";
import { multiplayerError } from "@/modules/battleship/multiplayer/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireBattleshipPlayer();
    const { id } = await params;
    return await matchStream({ req, topic: id, userId: user.id, snapshot: () => battleshipSnapshot(id, user.id), version: () => battleshipVersion(id) });
  } catch (error) { return multiplayerError(error); }
}
