import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { Prisma, type BoardGameKind, type BoardGameMatch } from "@/generated/prisma/client";
import { db, type Tx } from "@/core/db";
import { ONLINE_GAMES_ENABLED } from "@/core/features";
import { AppError } from "@/core/errors";
import { requireUser, toolRole } from "@/core/auth/session";
import { publish } from "@/core/realtime/hub";
import { CHESS_START_FEN, chessPositionKey, hasMatingMaterial, playChessMove } from "../chess/engine";
import { createXiangqiState, playXiangqiMove, type XMove, type XState } from "../xiangqi/engine";
import type { GameMove } from "../shared";

type ChessState = { fen: string; history?: string[] };
type StoredState = ChessState | XState;
type StoredMove = { by: string; notation: string; at: string };
type ChatMessage = { id: string; userId: string; name: string; text: string; kind: "text" | "sticker"; at: string };
const players = { host: { select: { id: true, name: true } }, guest: { select: { id: true, name: true } } } as const;
const code = () => randomBytes(4).toString("base64url").replace(/[-_]/g, "X").slice(0, 6).toUpperCase();
const json = (value: unknown) => value as Prisma.InputJsonValue;
/** cột JSON dạng mảng: dữ liệu cũ / lỗi → mảng rỗng thay vì làm hỏng cả trận */
const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
const toolOf = (kind: BoardGameKind) => (kind === "CHESS" ? "chess" : "xiangqi");
/** Phòng bỏ quên lâu hơn mức này không mời vào lại nữa. */
const RESUME_MS = 24 * 3_600_000;

export async function requireBoardGamePlayer(kind?: BoardGameKind) {
  if (!ONLINE_GAMES_ENABLED) throw new AppError("NOT_FOUND", "Chế độ đấu online đang tắt");
  const user = await requireUser();
  if (kind && !toolRole(user, toolOf(kind))) throw new AppError("FORBIDDEN", "Bạn chưa được cấp quyền chơi game này");
  return user;
}

async function raw(id: string) {
  const match = await db.boardGameMatch.findUnique({ where: { id }, include: players });
  if (!match) throw new AppError("NOT_FOUND", "Không tìm thấy trận đấu");
  return match;
}
const sideOf = (match: { hostId: string; guestId: string | null }, userId: string) => {
  if (match.hostId === userId) return "host" as const;
  if (match.guestId === userId) return "guest" as const;
  throw new AppError("FORBIDDEN", "Bạn không tham gia trận này");
};

/** Mọi thay đổi của một trận đi qua đây: khóa dòng nên hai yêu cầu cùng lúc được xử lần lượt, không đè nhau. */
async function locked(id: string, change: (match: BoardGameMatch, tx: Tx) => Promise<Prisma.BoardGameMatchUncheckedUpdateInput | null>) {
  const changed = await db.$transaction(async (tx: Tx) => {
    await tx.$queryRaw`SELECT "id" FROM "BoardGameMatch" WHERE "id" = ${id} FOR UPDATE`;
    const match = await tx.boardGameMatch.findUnique({ where: { id } });
    if (!match) throw new AppError("NOT_FOUND", "Không tìm thấy trận đấu");
    const data = await change(match, tx);
    if (data) await tx.boardGameMatch.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
    return !!data;
  });
  if (changed) publish(id);
}

/** Lúc hết giờ của người đang đi (giờ máy chủ), null nếu đồng hồ không chạy. */
export function deadlineOf(match: Pick<BoardGameMatch, "status" | "turnUserId" | "hostId" | "lastMoveAt" | "hostTimeMs" | "guestTimeMs">) {
  if (match.status !== "ACTIVE" || !match.turnUserId || !match.lastMoveAt) return null;
  return match.lastMoveAt.getTime() + (match.turnUserId === match.hostId ? match.hostTimeMs : match.guestTimeMs);
}

/** Dữ liệu kết thúc ván khi người đang đi đã hết giờ; null nếu còn giờ. */
function timeout(match: BoardGameMatch, now: number): Prisma.BoardGameMatchUncheckedUpdateInput | null {
  const deadline = deadlineOf(match);
  if (deadline === null || now < deadline) return null;
  const hostTurn = match.turnUserId === match.hostId;
  const opponentId = hostTurn ? match.guestId : match.hostId;
  const canWin = match.kind !== "CHESS" || hasMatingMaterial((match.state as ChessState).fen, hostTurn ? "b" : "w");
  return { status: "FINISHED", winnerId: canWin ? opponentId : null, result: canWin ? "timeout" : "timeout-draw", turnUserId: null, lastMoveAt: null, finishedAt: new Date(now), ...(hostTurn ? { hostTimeMs: 0 } : { guestTimeMs: 0 }) };
}

async function settle(id: string) {
  const match = await raw(id);
  const deadline = deadlineOf(match);
  if (deadline === null || Date.now() < deadline) return match;
  await locked(id, async (current) => timeout(current, Date.now()));
  return raw(id);
}

export async function createBoardGameMatch(userId: string, kind: BoardGameKind) {
  const state: StoredState = kind === "CHESS" ? { fen: CHESS_START_FEN, history: [chessPositionKey(CHESS_START_FEN)] } : createXiangqiState();
  for (let n = 0; n < 5; n++) try {
    return await db.boardGameMatch.create({ data: { kind, roomCode: code(), realtimeTopic: `board-game:${randomUUID()}`, hostId: userId, state: json(state) }, include: players });
  } catch (error) { if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error; }
  throw new AppError("INTERNAL", "Không thể tạo mã phòng");
}

export async function joinBoardGameMatch(userId: string, kind: BoardGameKind, roomCode: string) {
  const normalized = roomCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalized)) throw new AppError("VALIDATION", "Mã phòng phải có 6 ký tự");
  const found = await db.boardGameMatch.findUnique({ where: { roomCode: normalized } });
  if (!found || found.kind !== kind) throw new AppError("NOT_FOUND", "Không tìm thấy phòng phù hợp");
  await locked(found.id, async (match) => {
    if (match.hostId === userId || match.guestId === userId) return null;
    if (match.guestId || match.status !== "WAITING") throw new AppError("CONFLICT", "Phòng đã đủ người hoặc đã đóng");
    return { guestId: userId, status: "ACTIVE", turnUserId: match.hostId, lastMoveAt: new Date() };
  });
  return raw(found.id);
}

export async function getBoardGameMatch(id: string, userId: string) {
  sideOf(await raw(id), userId); // không cho người ngoài chạm vào trận, kể cả để chốt giờ
  const match = await settle(id);
  return { id: match.id, kind: match.kind, roomCode: match.roomCode, status: match.status, side: sideOf(match, userId), host: match.host, guest: match.guest, state: match.state, moves: list<StoredMove>(match.moves), messages: list<ChatMessage>(match.messages), turnUserId: match.turnUserId, winnerId: match.winnerId, result: match.result, hostTimeMs: match.hostTimeMs, guestTimeMs: match.guestTimeMs, lastMoveAt: match.lastMoveAt?.toISOString() ?? null, version: match.version };
}

export async function boardGameSnapshot(id: string, userId: string) {
  const match = await getBoardGameMatch(id, userId);
  const deadline = deadlineOf({ status: match.status, turnUserId: match.turnUserId, hostId: match.host.id, lastMoveAt: match.lastMoveAt ? new Date(match.lastMoveAt) : null, hostTimeMs: match.hostTimeMs, guestTimeMs: match.guestTimeMs });
  return { match, deadline, opponentId: (match.side === "host" ? match.guest?.id : match.host.id) ?? null };
}
export const boardGameVersion = async (id: string) => (await db.boardGameMatch.findUnique({ where: { id }, select: { version: true } }))?.version ?? -1;

/** Trận còn dở gần nhất của người chơi, để vào lại sau khi tải lại trang hoặc đổi máy. */
export async function currentBoardGameMatch(userId: string, kind: BoardGameKind) {
  const match = await db.boardGameMatch.findFirst({
    where: { kind, status: { in: ["WAITING", "ACTIVE"] }, updatedAt: { gte: new Date(Date.now() - RESUME_MS) }, OR: [{ hostId: userId }, { guestId: userId }] },
    orderBy: { updatedAt: "desc" }, select: { id: true },
  });
  if (!match) return null;
  const view = await getBoardGameMatch(match.id, userId);
  return view.status === "FINISHED" ? null : view;
}

export async function sendBoardGameMessage(id: string, userId: string, input: { text?: unknown; kind?: unknown }) {
  const text = typeof input?.text === "string" ? input.text.trim() : ""; const kind = input?.kind === "sticker" ? "sticker" : "text";
  if (!text || text.length > 200) throw new AppError("VALIDATION", "Tin nhắn phải có từ 1 đến 200 ký tự");
  await locked(id, async (match, tx) => {
    sideOf(match, userId);
    const current = list<ChatMessage>(match.messages); const last = [...current].reverse().find((item) => item.userId === userId);
    if (last && Date.now() - new Date(last.at).getTime() < 700) throw new AppError("RATE_LIMITED", "Bạn đang gửi tin nhắn quá nhanh");
    const { name } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
    const message: ChatMessage = { id: randomUUID(), userId, name, text, kind, at: new Date().toISOString() };
    return { messages: json([...current, message].slice(-100)) };
  });
}

/** `ply`: số nước người gửi đã thấy, để một nước đi gửi lặp hay gửi từ bàn cờ cũ không được tính. */
export async function moveBoardGame(id: string, userId: string, input: unknown) {
  let late = false;
  await locked(id, async (match) => {
    const side = sideOf(match, userId);
    const now = Date.now();
    const expired = timeout(match, now);
    if (expired) { late = true; return expired; }
    if (match.status !== "ACTIVE" || match.turnUserId !== userId) throw new AppError("CONFLICT", "Chưa đến lượt của bạn");
    const moves = list<StoredMove>(match.moves);
    const ply = (input as { ply?: unknown } | null)?.ply;
    if (ply !== undefined && ply !== moves.length) throw new AppError("CONFLICT", "Bàn cờ vừa thay đổi, hãy đi lại");
    const hostTurn = side === "host";
    const remaining = (hostTurn ? match.hostTimeMs : match.guestTimeMs) - (match.lastMoveAt ? now - match.lastMoveAt.getTime() : 0);
    let state: StoredState, notation: string, over: boolean, result: string, winnerId: string | null;
    if (match.kind === "CHESS") {
      const before = match.state as ChessState;
      const played = playChessMove(before.fen, input as GameMove);
      if (!played) throw new AppError("VALIDATION", "Nước cờ không hợp lệ");
      const key = chessPositionKey(played.fen);
      const history = [...(before.history ?? [chessPositionKey(before.fen)]), key];
      const repeated = !played.status.over && history.filter((k) => k === key).length >= 3;
      state = { fen: played.fen, history }; notation = played.move;
      over = played.status.over || repeated; result = repeated ? "threefold-repetition" : played.status.reason;
      winnerId = played.status.winner ? (played.status.winner === "white" ? match.hostId : match.guestId) : null;
    } else {
      const played = playXiangqiMove(match.state as unknown as XState, input as XMove);
      if (!played) throw new AppError("VALIDATION", "Nước cờ không hợp lệ");
      state = played.state; notation = `${played.move.from.x},${played.move.from.y} → ${played.move.to.x},${played.move.to.y}`;
      over = played.status.over; result = played.status.reason;
      winnerId = played.status.winner ? (played.status.winner === "red" ? match.hostId : match.guestId) : null;
    }
    return {
      state: json(state), moves: json([...moves, { by: userId, notation, at: new Date(now).toISOString() }]), result,
      ...(hostTurn ? { hostTimeMs: Math.max(0, remaining) } : { guestTimeMs: Math.max(0, remaining) }),
      turnUserId: over ? null : hostTurn ? match.guestId : match.hostId, lastMoveAt: over ? null : new Date(now),
      status: over ? "FINISHED" : "ACTIVE", winnerId, finishedAt: over ? new Date(now) : null,
    };
  });
  if (late) throw new AppError("CONFLICT", "Bạn đã hết giờ");
}

/** Đầu hàng khi đang chơi; hủy phòng khi còn chờ đối thủ. */
export async function resignBoardGame(id: string, userId: string) {
  await locked(id, async (match) => {
    const side = sideOf(match, userId);
    if (match.status === "WAITING") return { status: "ABANDONED", finishedAt: new Date() };
    if (match.status !== "ACTIVE") throw new AppError("CONFLICT", "Trận đấu đã kết thúc");
    return timeout(match, Date.now()) ?? { status: "FINISHED", winnerId: side === "host" ? match.guestId : match.hostId, result: "resign", turnUserId: null, lastMoveAt: null, finishedAt: new Date() };
  });
}
