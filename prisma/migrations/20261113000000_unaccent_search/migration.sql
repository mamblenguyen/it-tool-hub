-- Tìm kiếm không phân biệt dấu tiếng Việt: gõ "sap xep" vẫn ra "Sắp xếp", "dang nhap" ra "Đăng nhập".
-- unaccent là extension "trusted" (PostgreSQL 13+) như pg_trgm, nên chủ database tự tạo được (Neon, VPS, CI).
CREATE EXTENSION IF NOT EXISTS unaccent;

-- unaccent() không IMMUTABLE nên không dùng được trong index; bọc lại bằng hàm IMMUTABLE (cách làm chuẩn),
-- gọi rõ từ điển 'unaccent' để kết quả luôn cố định. Thêm lower() để so khớp không phân biệt hoa/thường.
CREATE OR REPLACE FUNCTION hub_fold(input text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT lower(public.unaccent('public.unaccent'::regdictionary, input)) $$;

-- Index trigram trên dạng đã bỏ dấu, để LIKE '%...%' vẫn nhanh khi dữ liệu nhiều.
CREATE INDEX "Document_title_fold_trgm_idx" ON "Document" USING GIN (hub_fold("title") gin_trgm_ops);
CREATE INDEX "Document_content_fold_trgm_idx" ON "Document" USING GIN (hub_fold("content") gin_trgm_ops);
CREATE INDEX "Endpoint_path_fold_trgm_idx" ON "Endpoint" USING GIN (hub_fold("path") gin_trgm_ops);
CREATE INDEX "Endpoint_summary_fold_trgm_idx" ON "Endpoint" USING GIN (hub_fold("summary") gin_trgm_ops);
