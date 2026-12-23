import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { Prisma, type BattleshipMatch } from "@/generated/prisma/client";
import { db, type Tx } from "@/core/db";
import { ONLINE_GAMES_ENABLED } from "@/core/features";
import { AppError } from "@/core/errors";
import { requireUser, toolRole } from "@/core/auth/session";
import { fire, hasWon, keyOf } from "../engine";
import { BOARD_SIZE, FLEET, type Board, type Coordinate } from "../types";
import { presence, publish } from "@/core/realtime/hub";

const json = (value: unknown) => value as Prisma.InputJsonValue;
/** Phòng bỏ quên lâu hơn mức này không mời vào lại nữa. */
const RESUME_MS = 24 * 3_600_000;
type ShotLog = { by: string; coordinate: string; result: "hit" | "miss" | "sunk"; at: string };
type ChatMessage = { id: string; userId: string; name: string; text: string; kind: "text" | "sticker"; at: string };

export async function requireBattleshipPlayer() {
  if (!ONLINE_GAMES_ENABLED) throw new AppError("NOT_FOUND", "Chế độ đấu online đang tắt");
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
const label = ({ row, col }: Coordinate) => `${"ABCDEFGHIJ"[col]}${row + 1}`;

export async function createMatch(userId: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.battleshipMatch.create({ data: { roomCode: roomCode(), realtimeTopic: `battleship:${randomUUID()}`, hostId: userId }, include: includePlayers });
    } catch (error) { if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error; }
  }
  throw new AppError("INTERNAL", "Không thể tạo mã phòng");
}

async function getRawMatch(id: string) {
  const match = await db.battleshipMatch.findUnique({ where: { id }, include: includePlayers });
  if (!match) throw new AppError("NOT_FOUND", "Không tìm thấy trận đấu");
  return match;
}

const sideOf = (match: { hostId: string; guestId: string | null }, userId: string) => {
  if (match.hostId === userId) return "host" as const;
  if (match.guestId === userId) return "guest" as const;
  throw new AppError("FORBIDDEN", "Bạn không tham gia trận này");
};

/** Mọi thay đổi của một trận đi qua đây: khóa dòng nên hai yêu cầu cùng lúc được xử lần lượt, không đè nhau. */
async function locked(id: string, change: (match: BattleshipMatch, tx: Tx) => Promise<Prisma.BattleshipMatchUncheckedUpdateInput | null>) {
  const changed = await db.$transaction(async (tx: Tx) => {
    await tx.$queryRaw`SELECT "id" FROM "BattleshipMatch" WHERE "id" = ${id} FOR UPDATE`;
    const match = await tx.battleshipMatch.findUnique({ where: { id } });
    if (!match) throw new AppError("NOT_FOUND", "Không tìm thấy trận đấu");
    const data = await change(match, tx);
    if (data) await tx.battleshipMatch.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
    return !!data;
  });
  if (changed) publish(id);
}

export async function joinMatch(userId: string, code: string) {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalized)) throw new AppError("VALIDATION", "Mã phòng phải có 6 ký tự");
  const found = await db.battleshipMatch.findUnique({ where: { roomCode: normalized } });
  if (!found) throw new AppError("NOT_FOUND", "Không tìm thấy phòng");
  await locked(found.id, async (match) => {
    if (match.hostId === userId || match.guestId === userId) return null;
    if (match.guestId || match.status !== "WAITING") throw new AppError("CONFLICT", "Phòng đã đủ người hoặc đã đóng");
    return { guestId: userId, status: "PLACEMENT" };
  });
  return getRawMatch(found.id);
}

export async function getMatchForUser(id: string, userId: string) {
  const match = await getRawMatch(id);
  const side = sideOf(match, userId);
  const own = asBoard(side === "host" ? match.hostBoard : match.guestBoard);
  const opponent = asBoard(side === "host" ? match.guestBoard : match.hostBoard);
  // Bảo mật: chỉ gửi tàu đối thủ đã chìm
  const safeOpponent = opponent ? { shots: opponent.shots, ships: opponent.ships.filter((ship) => ship.hits.length === ship.size) } : null;
  return {
    id: match.id, roomCode: match.roomCode, status: match.status, version: match.version,
    side, host: match.host, guest: match.guest, hostReady: match.hostReady, guestReady: match.guestReady,
    ownBoard: own, opponentBoard: safeOpponent, turnUserId: match.turnUserId, winnerId: match.winnerId,
    shots: match.shots as unknown as ShotLog[], messages: match.messages as unknown as ChatMessage[],
  };
}

export async function battleshipSnapshot(id: string, userId: string) {
  const match = await getMatchForUser(id, userId);
  return { match, opponentId: (match.side === "host" ? match.guest?.id : match.host.id) ?? null };
}
export const battleshipVersion = async (id: string) => (await db.battleshipMatch.findUnique({ where: { id }, select: { version: true } }))?.version ?? -1;

/** Trận còn dở gần nhất của người chơi, để vào lại sau khi tải lại trang hoặc đổi máy. */
export async function currentMatch(userId: string) {
  const match = await db.battleshipMatch.findFirst({
    where: { status: { in: ["WAITING", "PLACEMENT", "ACTIVE"] }, updatedAt: { gte: new Date(Date.now() - RESUME_MS) }, OR: [{ hostId: userId }, { guestId: userId }] },
    orderBy: { updatedAt: "desc" }, select: { id: true },
  });
  return match ? getMatchForUser(match.id, userId) : null;
}

export async function sendBattleshipMessage(id: string, userId: string, input: { text?: unknown; kind?: unknown }) {
  const text = typeof input?.text === "string" ? input.text.trim() : ""; const kind = input?.kind === "sticker" ? "sticker" : "text";
  if (!text || text.length > 200) throw new AppError("VALIDATION", "Tin nhắn phải có từ 1 đến 200 ký tự");
  await locked(id, async (match, tx) => {
    sideOf(match, userId);
    const current = match.messages as unknown as ChatMessage[]; const last = [...current].reverse().find((item) => item.userId === userId);
    if (last && Date.now() - new Date(last.at).getTime() < 700) throw new AppError("RATE_LIMITED", "Bạn đang gửi tin nhắn quá nhanh");
    const { name } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
    const message: ChatMessage = { id: randomUUID(), userId, name, text, kind, at: new Date().toISOString() };
    return { messages: json([...current, message].slice(-100)) };
  });
}

export async function readyMatch(id: string, userId: string, input: unknown) {
  const board = validateFleet(input);
  await locked(id, async (match) => {
    const side = sideOf(match, userId);
    if (!match.guestId) throw new AppError("CONFLICT", "Đang chờ đối thủ tham gia");
    if (match.status !== "PLACEMENT") throw new AppError("CONFLICT", "Không thể đổi đội hình lúc này");
    if (side === "host" ? match.hostReady : match.guestReady) throw new AppError("CONFLICT", "Bạn đã sẵn sàng rồi");
    const both = side === "host" ? match.guestReady : match.hostReady;
    return {
      ...(side === "host" ? { hostBoard: json(board), hostReady: true } : { guestBoard: json(board), guestReady: true }),
      ...(both ? { status: "ACTIVE" as const, turnUserId: match.hostId } : {}),
    };
  });
}

export async function fireMatch(id: string, userId: string, coordinate: Coordinate) {
  if (!Number.isInteger(coordinate?.row) || !Number.isInteger(coordinate?.col) || coordinate.row < 0 || coordinate.row >= BOARD_SIZE || coordinate.col < 0 || coordinate.col >= BOARD_SIZE) throw new AppError("VALIDATION", "Tọa độ không hợp lệ");
  await locked(id, async (match) => {
    const hostFiring = sideOf(match, userId) === "host";
    if (match.status !== "ACTIVE" || match.turnUserId !== userId) throw new AppError("CONFLICT", "Chưa đến lượt của bạn");
    const target = asBoard(hostFiring ? match.guestBoard : match.hostBoard); if (!target) throw new AppError("CONFLICT", "Đối thủ chưa bố trí hạm đội");
    const result = fire(target, coordinate); if (!result) throw new AppError("CONFLICT", "Ô này đã được bắn");
    const won = hasWon(result.board); const opponentId = hostFiring ? match.guestId! : match.hostId;
    return {
      ...(hostFiring ? { guestBoard: json(result.board) } : { hostBoard: json(result.board) }),
      shots: json([...(match.shots as unknown as ShotLog[]), { by: userId, coordinate: label(coordinate), result: result.kind, at: new Date().toISOString() }]),
      turnUserId: won ? null : result.kind === "miss" ? opponentId : userId,
      ...(won ? { status: "FINISHED" as const, winnerId: userId, finishedAt: new Date() } : {}),
    };
  });
}

/** Đầu hàng khi đã có đối thủ; hủy phòng khi còn chờ. */
export async function resignMatch(id: string, userId: string) {
  await locked(id, async (match) => {
    const side = sideOf(match, userId);
    if (match.status === "WAITING") return { status: "ABANDONED", finishedAt: new Date() };
    if (match.status !== "PLACEMENT" && match.status !== "ACTIVE") throw new AppError("CONFLICT", "Trận đấu đã kết thúc");
    return { status: "FINISHED", winnerId: side === "host" ? match.guestId : match.hostId, turnUserId: null, finishedAt: new Date() };
  });
}

/** Xử thắng khi đối thủ đang nợ lượt (hoặc chưa xếp tàu) và đã rời trận đủ lâu. */
export async function claimMatch(id: string, userId: string) {
  await locked(id, async (match) => {
    const side = sideOf(match, userId);
    const opponentId = side === "host" ? match.guestId : match.hostId;
    const waitingOnThem = (match.status === "ACTIVE" && match.turnUserId === opponentId) || (match.status === "PLACEMENT" && !(side === "host" ? match.guestReady : match.hostReady));
    const claimAt = opponentId ? presence(id, opponentId)?.claimAt : null;
    if (!waitingOnThem || !claimAt || Date.now() < claimAt) throw new AppError("CONFLICT", "Chưa thể xử thắng: đối thủ chưa rời trận đủ lâu");
    return { status: "FINISHED", winnerId: userId, turnUserId: null, finishedAt: new Date() };
  });
}
