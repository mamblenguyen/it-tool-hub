-- AlterTable
ALTER TABLE "AutopilotProject" ADD COLUMN     "githubAccountId" TEXT;

-- CreateTable
CREATE TABLE "AutopilotAccount" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "secretEnc" TEXT NOT NULL,
    "hint" TEXT NOT NULL DEFAULT '',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "limitedUntil" TIMESTAMP(3),
    "lastError" TEXT NOT NULL DEFAULT '',
    "login" TEXT NOT NULL DEFAULT '',
    "lastUsedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutopilotAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AutopilotAccount_kind_enabled_priority_idx" ON "AutopilotAccount"("kind", "enabled", "priority");

-- AddForeignKey
ALTER TABLE "AutopilotProject" ADD CONSTRAINT "AutopilotProject_githubAccountId_fkey" FOREIGN KEY ("githubAccountId") REFERENCES "AutopilotAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

