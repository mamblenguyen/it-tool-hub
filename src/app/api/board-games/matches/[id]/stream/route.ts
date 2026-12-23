import { matchStream } from "@/core/realtime/stream";
import { boardGameError } from "@/modules/board-games/multiplayer/http";
import { boardGameSnapshot, boardGameVersion, requireBoardGamePlayer } from "@/modules/board-games/multiplayer/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireBoardGamePlayer();
    const { id } = await params;
    return await matchStream({ req, topic: id, userId: user.id, snapshot: () => boardGameSnapshot(id, user.id), version: () => boardGameVersion(id) });
  } catch (error) { return boardGameError(error); }
}
