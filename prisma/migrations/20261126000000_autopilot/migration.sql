-- CreateTable
CREATE TABLE "AutopilotProject" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "error" TEXT NOT NULL DEFAULT '',
    "path" TEXT NOT NULL DEFAULT '',
    "baseBranch" TEXT NOT NULL DEFAULT 'main',
    "checks" TEXT[],
    "setup" TEXT NOT NULL DEFAULT '',
    "links" TEXT[],
    "push" BOOLEAN NOT NULL DEFAULT true,
    "pr" BOOLEAN NOT NULL DEFAULT true,
    "autoScan" BOOLEAN NOT NULL DEFAULT true,
    "lastScanDate" TEXT NOT NULL DEFAULT '',
    "scanRequestedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutopilotProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutopilotTask" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "status" TEXT NOT NULL DEFAULT 'todo',
    "source" TEXT NOT NULL DEFAULT 'user',
    "createdById" TEXT,
    "branch" TEXT NOT NULL DEFAULT '',
    "result" TEXT NOT NULL DEFAULT '',
    "stat" TEXT NOT NULL DEFAULT '',
    "prUrl" TEXT NOT NULL DEFAULT '',
    "pushNote" TEXT NOT NULL DEFAULT '',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "approvedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "log" TEXT NOT NULL DEFAULT '',
    "diff" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutopilotTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutopilotReport" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "added" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutopilotReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutopilotWorker" (
    "id" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3),
    "version" TEXT NOT NULL DEFAULT '',
    "pausedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutopilotWorker_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AutopilotTask_projectId_status_idx" ON "AutopilotTask"("projectId", "status");

-- CreateIndex
CREATE INDEX "AutopilotTask_status_approvedAt_idx" ON "AutopilotTask"("status", "approvedAt");

-- CreateIndex
CREATE INDEX "AutopilotReport_projectId_createdAt_idx" ON "AutopilotReport"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "AutopilotTask" ADD CONSTRAINT "AutopilotTask_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "AutopilotProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutopilotReport" ADD CONSTRAINT "AutopilotReport_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "AutopilotProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

