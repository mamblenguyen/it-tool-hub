import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { Prisma, type BattleshipMatch } from "@/generated/prisma/client";
import { db, type Tx } from "@/core/db";
import { AppError } from "@/core/errors";
import { requireUser, toolRole } from "@/core/auth/session";
import { fire, hasWon, keyOf } from "../engine";
import { BOARD_SIZE, FLEET, type Board, type Coordinate } from "../types";
import { broadcastMatchEvent } from "../realtime/server";

type MatchWithPlayers = BattleshipMatch & { host: { id: string; name: string }; guest: { id: string; name: string } | null };
type ShotLog = { by: string; coordinate: string; result: "hit" | "miss" | "sunk"; at: string };
type ChatMessage = { id: string; userId: string; name: string; text: string; kind: "text" | "sticker"; at: string };

export async function requireBattleshipPlayer() {
  const user = await requireUser();
  if (!toolRole(user, "battleship")) throw new AppError("FORBIDDEN", "Bạn chưa được cấp quyền chơi Battleship");
  return user;
}

function asBoard(value: Prisma.JsonValue | null): Board | null {
  return value ? value as unknown as Board : null;
}

export function validateFleet(value: unknown): Board {
  if (!value || typeof value !== "object") throw new AppError("VALIDATION", "Hạm đội không hợp lệ");
  const board = value as Board;
  if (!Array.isArray(board.ships) || board.ships.length !== FLEET.length) throw new AppError("VALIDATION", "Phải bố trí đủ 5 tàu");
  const occupied = new Set<string>();
  const normalized = FLEET.map((definition) => {
    const ship = board.ships.find((item) => item?.id === definition.id);
    if (!ship || ship.name !== definition.name || ship.size !== definition.size || !Array.isArray(ship.cells) || ship.cells.length !== definition.size) throw new AppError("VALIDATION", `Tàu ${definition.name} không hợp lệ`);
    const rows = new Set(ship.cells.map((cell) => cell.row)); const cols = new Set(ship.cells.map((cell) => cell.col));
    if (rows.size !== 1 && cols.size !== 1) throw new AppError("VALIDATION", `Tàu ${definition.name} phải nằm trên một đường thẳng`);
    const ordered = [...ship.cells].sort((a, b) => a.row - b.row || a.col - b.col);
    for (let i = 0; i < ordered.length; i++) {
      const cell = ordered[i];
      if (!Number.isInteger(cell.row) || !Number.isInteger(cell.col) || cell.row < 0 || cell.row >= BOARD_SIZE || cell.col < 0 || cell.col >= BOARD_SIZE) throw new AppError("VALIDATION", "Tàu vượt khỏi bàn chơi");
      if (i && Math.abs(ordered[i - 1].row - cell.row) + Math.abs(ordered[i - 1].col - cell.col) !== 1) throw new AppError("VALIDATION", `Tàu ${definition.name} không liền nhau`);
      const key = keyOf(cell); if (occupied.has(key)) throw new AppError("VALIDATION", "Các tàu không được chồng lên nhau"); occupied.add(key);
    }
    return { ...definition, cells: ordered, hits: [] };
  });
  return { ships: normalized, shots: {} };
}

const roomCode = () => randomBytes(4).toString("base64url").replace(/[-_]/g, "A").slice(0, 6).toUpperCase();
const includePlayers = { host: { select: { id: true, name: true } }, guest: { select: { id: true, name: true } } } as const;
async function notify(topic: string, event: Parameters<typeof broadcastMatchEvent>[1]) {
  try { await broadcastMatchEvent(topic, event); }
  catch (error) { console.error("Supabase Battleship broadcast failed; clients will use polling fallback", error); }
}

export async function createMatch(userId: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.battleshipMatch.create({ data: { roomCode: roomCode(), realtimeTopic: `battleship:${randomUUID()}`, hostId: userId }, include: includePlayers });
    } catch (error) { if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error; }
  }
  throw new AppError("INTERNAL", "Không thể tạo mã phòng");
}

export async function joinMatch(userId: string, code: string) {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalized)) throw new AppError("VALIDATION", "Mã phòng phải có 6 ký tự");
  const match = await db.battleshipMatch.findUnique({ where: { roomCode: normalized } });
  if (!match) throw new AppError("NOT_FOUND", "Không tìm thấy phòng");
  if (match.hostId === userId || match.guestId === userId) return getRawMatch(match.id);
  if (match.guestId || match.status !== "WAITING") throw new AppError("CONFLICT", "Phòng đã đủ người hoặc đã bắt đầu");
  const result = await db.battleshipMatch.updateMany({ where: { id: match.id, guestId: null, status: "WAITING", version: match.version }, data: { guestId: userId, status: "PLACEMENT", version: { increment: 1 } } });
  if (!result.count) throw new AppError("CONFLICT", "Có người khác vừa tham gia phòng");
  const updated = await getRawMatch(match.id);
  await notify(updated.realtimeTopic, { type: "player_joined", matchId: updated.id, version: updated.version });
  return updated;
}

async function getRawMatch(id: string) {
  const match = await db.battleshipMatch.findUnique({ where: { id }, include: includePlayers });
  if (!match) throw new AppError("NOT_FOUND", "Không tìm thấy trận đấu");
  return match;
}

export async function getMatchForUser(id: string, userId: string) {
  const match = await getRawMatch(id);
  const side = match.hostId === userId ? "host" : match.guestId === userId ? "guest" : null;
  if (!side) throw new AppError("FORBIDDEN", "Bạn không tham gia trận này");
  const own = asBoard(side === "host" ? match.hostBoard : match.guestBoard);
  const opponent = asBoard(side === "host" ? match.guestBoard : match.hostBoard);
  const safeOpponent = opponent ? { shots: opponent.shots, ships: opponent.ships.filter((ship) => ship.hits.length === ship.size) } : null;
  return {
    id: match.id, roomCode: match.roomCode, realtimeTopic: match.realtimeTopic, status: match.status, version: match.version,
    side, host: match.host, guest: match.guest, hostReady: match.hostReady, guestReady: match.guestReady,
    ownBoard: own, opponentBoard: safeOpponent, turnUserId: match.turnUserId, winnerId: match.winnerId,
    shots: match.shots as unknown as ShotLog[], messages: match.messages as unknown as ChatMessage[],
  };
}

export async function sendBattleshipMessage(id: string, userId: string, input: { text?: unknown; kind?: unknown }) {
  const match = await getRawMatch(id); const player = match.hostId === userId ? match.host : match.guestId === userId ? match.guest : null;
  if (!player) throw new AppError("FORBIDDEN", "Bạn không tham gia trận này");
  const text = typeof input.text === "string" ? input.text.trim() : ""; const kind = input.kind === "sticker" ? "sticker" : "text";
  if (!text || text.length > 200) throw new AppError("VALIDATION", "Tin nhắn phải có từ 1 đến 200 ký tự");
  const current = match.messages as unknown as ChatMessage[]; const last = [...current].reverse().find(item => item.userId === userId);
  if (last && Date.now() - new Date(last.at).getTime() < 700) throw new AppError("CONFLICT", "Bạn đang gửi tin nhắn quá nhanh");
  const message: ChatMessage = { id: randomUUID(), userId, name: player.name, text, kind, at: new Date().toISOString() };
  const changed = await db.battleshipMatch.updateMany({ where: { id, version: match.version }, data: { messages: [...current, message].slice(-100) as unknown as Prisma.InputJsonValue, version: { increment: 1 } } });
  if (!changed.count) throw new AppError("CONFLICT", "Trận vừa cập nhật, hãy gửi lại"); const updated = await getRawMatch(id); await notify(updated.realtimeTopic, { type: "state_invalidated", matchId: id, version: updated.version }); return updated;
}

export async function readyMatch(id: string, userId: string, input: unknown) {
  const board = validateFleet(input); const match = await getRawMatch(id);
  const side = match.hostId === userId ? "host" : match.guestId === userId ? "guest" : null;
  if (!side) throw new AppError("FORBIDDEN", "Bạn không tham gia trận này");
  if (!match.guestId) throw new AppError("CONFLICT", "Đang chờ đối thủ tham gia");
  if (match.status !== "PLACEMENT") throw new AppError("CONFLICT", "Không thể đổi đội hình lúc này");
  const otherReady = side === "host" ? match.guestReady : match.hostReady;
  const data: Prisma.BattleshipMatchUpdateManyMutationInput = side === "host" ? { hostBoard: board as unknown as Prisma.InputJsonValue, hostReady: true } : { guestBoard: board as unknown as Prisma.InputJsonValue, guestReady: true };
  Object.assign(data, otherReady ? { status: "ACTIVE", turnUserId: match.hostId } : {}, { version: { increment: 1 } });
  const result = await db.battleshipMatch.updateMany({ where: { id, version: match.version, status: "PLACEMENT" }, data });
  if (!result.count) throw new AppError("CONFLICT", "Trạng thái trận vừa thay đổi, vui lòng thử lại");
  const updated = await getRawMatch(id);
  await notify(updated.realtimeTopic, { type: "player_ready", matchId: id, version: updated.version });
  return updated;
}

export async function fireMatch(id: string, userId: string, coordinate: Coordinate) {
  if (!Number.isInteger(coordinate?.row) || !Number.isInteger(coordinate?.col) || coordinate.row < 0 || coordinate.row >= BOARD_SIZE || coordinate.col < 0 || coordinate.col >= BOARD_SIZE) throw new AppError("VALIDATION", "Tọa độ không hợp lệ");
  const outcome = await db.$transaction(async (tx: Tx) => {
    const match = await tx.battleshipMatch.findUnique({ where: { id }, include: includePlayers });
    if (!match) throw new AppError("NOT_FOUND", "Không tìm thấy trận đấu");
    if (match.status !== "ACTIVE" || match.turnUserId !== userId) throw new AppError("CONFLICT", "Chưa đến lượt của bạn");
    const hostFiring = match.hostId === userId; if (!hostFiring && match.guestId !== userId) throw new AppError("FORBIDDEN", "Bạn không tham gia trận này");
    const target = asBoard(hostFiring ? match.guestBoard : match.hostBoard); if (!target) throw new AppError("CONFLICT", "Đối thủ chưa bố trí hạm đội");
    const result = fire(target, coordinate); if (!result) throw new AppError("CONFLICT", "Ô này đã được bắn");
    const won = hasWon(result.board); const opponentId = hostFiring ? match.guestId! : match.hostId;
    const shots = [...(match.shots as unknown as ShotLog[]), { by: userId, coordinate: `${"ABCDEFGHIJ"[coordinate.col]}${coordinate.row + 1}`, result: result.kind, at: new Date().toISOString() }];
    const data: Prisma.BattleshipMatchUpdateManyMutationInput = {
      ...(hostFiring ? { guestBoard: result.board as unknown as Prisma.InputJsonValue } : { hostBoard: result.board as unknown as Prisma.InputJsonValue }),
      shots: shots as unknown as Prisma.InputJsonValue, turnUserId: won ? null : result.kind === "miss" ? opponentId : userId,
      ...(won ? { status: "FINISHED", winnerId: userId, finishedAt: new Date() } : {}), version: { increment: 1 },
    };
    const changed = await tx.battleshipMatch.updateMany({ where: { id, version: match.version, turnUserId: userId, status: "ACTIVE" }, data });
    if (!changed.count) throw new AppError("CONFLICT", "Lượt bắn đã được xử lý ở thiết bị khác");
    return { match: await tx.battleshipMatch.findUniqueOrThrow({ where: { id } }), result: result.kind, won };
  });
  await notify(outcome.match.realtimeTopic, { type: outcome.won ? "match_finished" : "shot_resolved", matchId: id, version: outcome.match.version, ...(!outcome.won ? { coordinate: `${"ABCDEFGHIJ"[coordinate.col]}${coordinate.row + 1}`, result: outcome.result } : {}) } as Parameters<typeof broadcastMatchEvent>[1]);
  return outcome;
}

