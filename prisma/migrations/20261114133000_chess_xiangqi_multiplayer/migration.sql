CREATE TYPE "BoardGameKind" AS ENUM ('CHESS', 'XIANGQI');
CREATE TYPE "BoardGameMatchStatus" AS ENUM ('WAITING', 'ACTIVE', 'FINISHED', 'ABANDONED');

CREATE TABLE "BoardGameMatch" (
  "id" TEXT NOT NULL,
  "kind" "BoardGameKind" NOT NULL,
  "roomCode" TEXT NOT NULL,
  "realtimeTopic" TEXT NOT NULL,
  "status" "BoardGameMatchStatus" NOT NULL DEFAULT 'WAITING',
  "hostId" TEXT NOT NULL,
  "guestId" TEXT,
  "state" JSONB NOT NULL,
  "moves" JSONB NOT NULL DEFAULT '[]',
  "turnUserId" TEXT,
  "winnerId" TEXT,
  "result" TEXT,
  "timeControlSeconds" INTEGER NOT NULL DEFAULT 600,
  "hostTimeMs" INTEGER NOT NULL DEFAULT 600000,
  "guestTimeMs" INTEGER NOT NULL DEFAULT 600000,
  "lastMoveAt" TIMESTAMP(3),
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "finishedAt" TIMESTAMP(3),
  CONSTRAINT "BoardGameMatch_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BoardGameMatch_roomCode_key" ON "BoardGameMatch"("roomCode");
CREATE UNIQUE INDEX "BoardGameMatch_realtimeTopic_key" ON "BoardGameMatch"("realtimeTopic");
CREATE INDEX "BoardGameMatch_kind_status_updatedAt_idx" ON "BoardGameMatch"("kind", "status", "updatedAt");
CREATE INDEX "BoardGameMatch_hostId_updatedAt_idx" ON "BoardGameMatch"("hostId", "updatedAt");
CREATE INDEX "BoardGameMatch_guestId_updatedAt_idx" ON "BoardGameMatch"("guestId", "updatedAt");
ALTER TABLE "BoardGameMatch" ADD CONSTRAINT "BoardGameMatch_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BoardGameMatch" ADD CONSTRAINT "BoardGameMatch_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BoardGameMatch" ADD CONSTRAINT "BoardGameMatch_winnerId_fkey" FOREIGN KEY ("winnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
