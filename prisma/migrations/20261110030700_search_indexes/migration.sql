-- Trigram indexes make the case-insensitive substring search (ILIKE '%term%') fast.
-- pg_trgm is a "trusted" extension (PostgreSQL 13+), so the database owner may create it.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Tool: Tài liệu API (mang từ Docs-api)
CREATE INDEX "Document_title_trgm_idx" ON "Document" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "Document_content_trgm_idx" ON "Document" USING GIN ("content" gin_trgm_ops);
CREATE INDEX "Endpoint_path_trgm_idx" ON "Endpoint" USING GIN ("path" gin_trgm_ops);
CREATE INDEX "Endpoint_summary_trgm_idx" ON "Endpoint" USING GIN ("summary" gin_trgm_ops);

-- Tool: Công việc
CREATE INDEX "Task_title_trgm_idx" ON "Task" USING GIN ("title" gin_trgm_ops);
