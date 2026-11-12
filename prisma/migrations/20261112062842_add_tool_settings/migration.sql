-- CreateTable
CREATE TABLE "ToolSetting" (
    "id" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT,
    "secret" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ToolSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ToolSetting_tool_idx" ON "ToolSetting"("tool");

-- CreateIndex
CREATE UNIQUE INDEX "ToolSetting_tool_key_key" ON "ToolSetting"("tool", "key");
