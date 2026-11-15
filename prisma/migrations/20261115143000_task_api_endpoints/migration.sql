CREATE TYPE "TaskKind" AS ENUM ('GENERAL', 'CODE', 'API');

ALTER TABLE "Task" ADD COLUMN "kind" "TaskKind" NOT NULL DEFAULT 'GENERAL';

CREATE TABLE "TaskApiEndpoint" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "endpointId" TEXT,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskApiEndpoint_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TaskApiEndpoint_taskId_endpointId_key" ON "TaskApiEndpoint"("taskId", "endpointId");
CREATE INDEX "TaskApiEndpoint_taskId_idx" ON "TaskApiEndpoint"("taskId");
CREATE INDEX "TaskApiEndpoint_endpointId_idx" ON "TaskApiEndpoint"("endpointId");

ALTER TABLE "TaskApiEndpoint" ADD CONSTRAINT "TaskApiEndpoint_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TaskApiEndpoint" ADD CONSTRAINT "TaskApiEndpoint_endpointId_fkey" FOREIGN KEY ("endpointId") REFERENCES "Endpoint"("id") ON DELETE SET NULL ON UPDATE CASCADE;
