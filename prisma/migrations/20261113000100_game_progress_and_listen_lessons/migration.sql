-- CreateTable
CREATE TABLE "UserToolData" (
    "userId" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserToolData_pkey" PRIMARY KEY ("userId","tool","key")
);

-- CreateTable
CREATE TABLE "ListenLesson" (
    "id" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "audioId" TEXT,
    "publishedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListenLesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListenAudio" (
    "id" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListenAudio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ListenLesson_language_idx" ON "ListenLesson"("language");

-- AddForeignKey
ALTER TABLE "UserToolData" ADD CONSTRAINT "UserToolData_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListenLesson" ADD CONSTRAINT "ListenLesson_audioId_fkey" FOREIGN KEY ("audioId") REFERENCES "ListenAudio"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListenLesson" ADD CONSTRAINT "ListenLesson_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListenAudio" ADD CONSTRAINT "ListenAudio_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
