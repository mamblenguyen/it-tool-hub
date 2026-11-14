CREATE TYPE "BattleshipMatchStatus" AS ENUM ('WAITING', 'PLACEMENT', 'ACTIVE', 'FINISHED', 'ABANDONED');

CREATE TABLE "BattleshipMatch" (
    "id" TEXT NOT NULL,
    "roomCode" TEXT NOT NULL,
    "realtimeTopic" TEXT NOT NULL,
    "status" "BattleshipMatchStatus" NOT NULL DEFAULT 'WAITING',
    "hostId" TEXT NOT NULL,
    "guestId" TEXT,
    "hostBoard" JSONB,
    "guestBoard" JSONB,
    "hostReady" BOOLEAN NOT NULL DEFAULT false,
    "guestReady" BOOLEAN NOT NULL DEFAULT false,
    "turnUserId" TEXT,
    "winnerId" TEXT,
    "shots" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    CONSTRAINT "BattleshipMatch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BattleshipMatch_roomCode_key" ON "BattleshipMatch"("roomCode");
CREATE UNIQUE INDEX "BattleshipMatch_realtimeTopic_key" ON "BattleshipMatch"("realtimeTopic");
CREATE INDEX "BattleshipMatch_hostId_updatedAt_idx" ON "BattleshipMatch"("hostId", "updatedAt");
CREATE INDEX "BattleshipMatch_guestId_updatedAt_idx" ON "BattleshipMatch"("guestId", "updatedAt");
CREATE INDEX "BattleshipMatch_status_updatedAt_idx" ON "BattleshipMatch"("status", "updatedAt");
ALTER TABLE "BattleshipMatch" ADD CONSTRAINT "BattleshipMatch_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BattleshipMatch" ADD CONSTRAINT "BattleshipMatch_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BattleshipMatch" ADD CONSTRAINT "BattleshipMatch_winnerId_fkey" FOREIGN KEY ("winnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
