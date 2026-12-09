-- Bán một gói trả phí duy nhất ("Trọn bộ": toàn bộ tool) và một gói miễn phí (vài tool cơ bản).
-- Thêm cách bán "trả một lần, dùng trọn đời".
ALTER TYPE "BillingPeriod" ADD VALUE 'LIFETIME';

ALTER TABLE "Plan" ADD COLUMN "priceLifetime" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "allTools" BOOLEAN NOT NULL DEFAULT false;

-- Giữ lại đúng một gói trả phí (gói nhiều tool nhất) làm gói "Trọn bộ"; giá để 0 cho quản trị viên tự nhập.
-- Các gói trả phí còn lại chỉ ngừng bán (không xóa) để đơn hàng và thuê bao cũ vẫn tra cứu được.
WITH keep AS (
  SELECT "id" FROM "Plan" WHERE NOT "isFree" ORDER BY cardinality("tools") DESC, "position", "createdAt" LIMIT 1
)
UPDATE "Plan" SET
  "name" = 'Trọn bộ',
  "description" = 'Dùng toàn bộ công cụ, kể cả công cụ mới thêm sau này.',
  "allTools" = true,
  "active" = true,
  "priceMonthly" = 0,
  "priceYearly" = 0,
  "priceLifetime" = 0,
  "position" = 1
WHERE "id" IN (SELECT "id" FROM keep);

UPDATE "Plan" SET "active" = false WHERE NOT "isFree" AND NOT "allTools";
