import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { Prisma, type BoardGameKind } from "@/generated/prisma/client";
import { db, type Tx } from "@/core/db";
import { AppError } from "@/core/errors";
import { requireUser, toolRole } from "@/core/auth/session";
import { CHESS_START_FEN, playChessMove } from "../chess/engine";
import { createXiangqiState, playXiangqiMove, type XMove, type XState } from "../xiangqi/engine";
import type { GameMove } from "../shared";
import { broadcastBoardGame } from "./realtime-server";

type StoredState = { fen: string } | XState;
type StoredMove = { by: string; notation: string; at: string };
type ChatMessage = { id: string; userId: string; name: string; text: string; kind: "text" | "sticker"; at: string };
const players = { host: { select: { id: true, name: true } }, guest: { select: { id: true, name: true } } } as const;
const code = () => randomBytes(4).toString("base64url").replace(/[-_]/g, "X").slice(0, 6).toUpperCase();
const json = (value: unknown) => value as Prisma.InputJsonValue;
/** cột JSON dạng mảng: dữ liệu cũ / lỗi → mảng rỗng thay vì làm hỏng cả trận */
const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

export async function requireBoardGamePlayer(kind?: BoardGameKind) {
  const user = await requireUser();
  if (kind && !toolRole(user, kind === "CHESS" ? "chess" : "xiangqi")) throw new AppError("FORBIDDEN", "Bạn chưa được cấp quyền chơi game này");
  return user;
}
async function raw(id: string) {
  const match = await db.boardGameMatch.findUnique({ where: { id }, include: players });
  if (!match) throw new AppError("NOT_FOUND", "Không tìm thấy trận đấu");
  return match;
}
async function notify(topic: string, id: string, version: number) {
  try { await broadcastBoardGame(topic, { matchId: id, version }); }
  catch (error) { console.error("Board-game realtime failed; polling remains active", error); }
}
export async function createBoardGameMatch(userId: string, kind: BoardGameKind) {
  const state: StoredState = kind === "CHESS" ? { fen: CHESS_START_FEN } : createXiangqiState();
  for (let n = 0; n < 5; n++) try {
    return await db.boardGameMatch.create({ data: { kind, roomCode: code(), realtimeTopic: `board-game:${randomUUID()}`, hostId: userId, state: json(state) }, include: players });
  } catch (error) { if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error; }
  throw new AppError("INTERNAL", "Không thể tạo mã phòng");
}
export async function joinBoardGameMatch(userId: string, kind: BoardGameKind, roomCode: string) {
  const normalized = roomCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalized)) throw new AppError("VALIDATION", "Mã phòng phải có 6 ký tự");
  const match = await db.boardGameMatch.findUnique({ where: { roomCode: normalized } });
  if (!match || match.kind !== kind) throw new AppError("NOT_FOUND", "Không tìm thấy phòng phù hợp");
  if (match.hostId === userId || match.guestId === userId) return raw(match.id);
  if (match.guestId || match.status !== "WAITING") throw new AppError("CONFLICT", "Phòng đã đủ người hoặc đã bắt đầu");
  const changed = await db.boardGameMatch.updateMany({ where: { id: match.id, version: match.version, guestId: null }, data: { guestId: userId, status: "ACTIVE", turnUserId: match.hostId, lastMoveAt: new Date(), version: { increment: 1 } } });
  if (!changed.count) throw new AppError("CONFLICT", "Một người khác vừa tham gia phòng");
  const updated = await raw(match.id); await notify(updated.realtimeTopic, updated.id, updated.version); return updated;
}
export async function getBoardGameMatch(id: string, userId: string) {
  const match = await raw(id); const side = match.hostId === userId ? "host" : match.guestId === userId ? "guest" : null;
  if (!side) throw new AppError("FORBIDDEN", "Bạn không tham gia trận này");
  return { id: match.id, kind: match.kind, roomCode: match.roomCode, realtimeTopic: match.realtimeTopic, status: match.status, side, host: match.host, guest: match.guest, state: match.state, moves: list<StoredMove>(match.moves), messages: list<ChatMessage>(match.messages), turnUserId: match.turnUserId, winnerId: match.winnerId, result: match.result, hostTimeMs: match.hostTimeMs, guestTimeMs: match.guestTimeMs, lastMoveAt: match.lastMoveAt?.toISOString() ?? null, version: match.version };
}
export async function sendBoardGameMessage(id: string, userId: string, input: { text?: unknown; kind?: unknown }) {
  const match = await raw(id); const player = match.hostId === userId ? match.host : match.guestId === userId ? match.guest : null;
  if (!player) throw new AppError("FORBIDDEN", "Bạn không tham gia trận này");
  const text = typeof input.text === "string" ? input.text.trim() : ""; const kind = input.kind === "sticker" ? "sticker" : "text";
  if (!text || text.length > 200) throw new AppError("VALIDATION", "Tin nhắn phải có từ 1 đến 200 ký tự");
  const current = list<ChatMessage>(match.messages); const last = [...current].reverse().find(item => item.userId === userId);
  if (last && Date.now() - new Date(last.at).getTime() < 700) throw new AppError("CONFLICT", "Bạn đang gửi tin nhắn quá nhanh");
  const message: ChatMessage = { id: randomUUID(), userId, name: player.name, text, kind, at: new Date().toISOString() };
  const changed = await db.boardGameMatch.updateMany({ where: { id, version: match.version }, data: { messages: json([...current, message].slice(-100)), version: { increment: 1 } } });
  if (!changed.count) throw new AppError("CONFLICT", "Trận vừa cập nhật, hãy gửi lại"); const updated = await raw(id); await notify(updated.realtimeTopic, id, updated.version); return updated;
}
export async function moveBoardGame(id: string, userId: string, input: unknown) {
  const outcome = await db.$transaction(async (tx: Tx) => {
    const match = await tx.boardGameMatch.findUnique({ where: { id } });
    if (!match) throw new AppError("NOT_FOUND", "Không tìm thấy trận đấu");
    if (match.status !== "ACTIVE" || match.turnUserId !== userId) throw new AppError("CONFLICT", "Chưa đến lượt của bạn");
    const hostTurn = match.hostId === userId; if (!hostTurn && match.guestId !== userId) throw new AppError("FORBIDDEN", "Bạn không tham gia trận này");
    const elapsed = match.lastMoveAt ? Date.now() - match.lastMoveAt.getTime() : 0;
    const remaining = Math.max(0, (hostTurn ? match.hostTimeMs : match.guestTimeMs) - elapsed);
    let state: StoredState, notation: string, over = remaining === 0, result = over ? "timeout" : "", winnerId: string | null = over ? (hostTurn ? match.guestId! : match.hostId) : null;
    if (!over && match.kind === "CHESS") {
      const played = playChessMove((match.state as { fen: string }).fen, input as GameMove); if (!played) throw new AppError("VALIDATION", "Nước cờ không hợp lệ");
      state = { fen: played.fen }; notation = played.move; over = played.status.over; result = played.status.reason; winnerId = played.status.winner ? (played.status.winner === "white" ? match.hostId : match.guestId!) : null;
    } else if (!over) {
      const played = playXiangqiMove(match.state as unknown as XState, input as XMove); if (!played) throw new AppError("VALIDATION", "Nước cờ không hợp lệ");
      state = played.state; notation = `${played.move.from.x},${played.move.from.y} → ${played.move.to.x},${played.move.to.y}`; over = played.status.over; result = played.status.reason; winnerId = played.status.winner ? (played.status.winner === "red" ? match.hostId : match.guestId!) : null;
    } else { state = match.state as unknown as StoredState; notation = "Hết giờ"; }
    const moves = [...list<StoredMove>(match.moves), { by: userId, notation, at: new Date().toISOString() }];
    const changed = await tx.boardGameMatch.updateMany({ where: { id, version: match.version, turnUserId: userId, status: "ACTIVE" }, data: { state: json(state), moves: json(moves), ...(hostTurn ? { hostTimeMs: remaining } : { guestTimeMs: remaining }), turnUserId: over ? null : hostTurn ? match.guestId : match.hostId, lastMoveAt: over ? null : new Date(), status: over ? "FINISHED" : "ACTIVE", winnerId, result, finishedAt: over ? new Date() : null, version: { increment: 1 } } });
    if (!changed.count) throw new AppError("CONFLICT", "Trận đấu vừa thay đổi ở thiết bị khác");
    return tx.boardGameMatch.findUniqueOrThrow({ where: { id } });
  }); await notify(outcome.realtimeTopic, outcome.id, outcome.version); return outcome;
}
export async function resignBoardGame(id: string, userId: string) {
  const match = await raw(id); if (match.hostId !== userId && match.guestId !== userId) throw new AppError("FORBIDDEN", "Bạn không tham gia trận này");
  if (match.status !== "ACTIVE") throw new AppError("CONFLICT", "Trận đấu chưa bắt đầu hoặc đã kết thúc");
  const winnerId = match.hostId === userId ? match.guestId! : match.hostId;
  const changed = await db.boardGameMatch.updateMany({ where: { id, version: match.version, status: "ACTIVE" }, data: { status: "FINISHED", winnerId, result: "resign", turnUserId: null, finishedAt: new Date(), version: { increment: 1 } } });
  if (!changed.count) throw new AppError("CONFLICT", "Trận đấu vừa thay đổi"); const updated = await raw(id); await notify(updated.realtimeTopic, id, updated.version); return updated;
}
