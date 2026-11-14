import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/core/db";
import { keyOf, randomFleet } from "../engine";
import { createMatch, fireMatch, getMatchForUser, joinMatch, readyMatch } from "./service";

const tag = `battleship-${Date.now()}`;
let hostId = ""; let guestId = "";

beforeAll(async () => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL; delete process.env.SUPABASE_SECRET_KEY;
  hostId = (await db.user.create({ data: { email: `${tag}-host@test.local`, name: "Host", passwordHash: "test" } })).id;
  guestId = (await db.user.create({ data: { email: `${tag}-guest@test.local`, name: "Guest", passwordHash: "test" } })).id;
});

afterAll(async () => {
  await db.user.deleteMany({ where: { email: { startsWith: tag } } });
  await db.$disconnect();
});

describe("Battleship multiplayer match lifecycle", () => {
  it("creates, joins, readies and enforces hit/miss turn rules", async () => {
    const created = await createMatch(hostId);
    const joined = await joinMatch(guestId, created.roomCode);
    expect(joined.status).toBe("PLACEMENT");
    const hostBoard = randomFleet(); const guestBoard = randomFleet();
    await readyMatch(created.id, hostId, hostBoard);
    await readyMatch(created.id, guestId, guestBoard);
    expect((await getMatchForUser(created.id, hostId)).turnUserId).toBe(hostId);

    const hit = guestBoard.ships[0].cells[0];
    await fireMatch(created.id, hostId, hit);
    expect((await getMatchForUser(created.id, hostId)).turnUserId).toBe(hostId);

    const occupied = new Set(guestBoard.ships.flatMap((ship) => ship.cells.map(keyOf)));
    const miss = Array.from({ length: 100 }, (_, i) => ({ row: Math.floor(i / 10), col: i % 10 })).find((cell) => !occupied.has(keyOf(cell)))!;
    await fireMatch(created.id, hostId, miss);
    expect((await getMatchForUser(created.id, guestId)).turnUserId).toBe(guestId);
  });
});
