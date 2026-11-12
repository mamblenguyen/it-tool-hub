-- Mỗi công việc phải thuộc một dự án.
--
-- 1. Công việc chưa có dự án (dữ liệu cũ, dữ liệu chuyển từ OurTask) được chuyển vào dự án "Chung", tạo tự động
--    và chỉ khi thật sự có công việc như vậy. Quản trị / Quản lý chuyển chúng sang dự án đúng sau.
--    Id cố định: script chuyển dữ liệu OurTask dùng lại đúng dự án này (xem GENERAL_PROJECT_ID trong model.ts).
INSERT INTO "TaskProject" ("id", "name", "description", "status", "createdAt", "updatedAt")
SELECT 'task-project-general', 'Chung',
       'Tạo tự động cho các công việc chưa thuộc dự án nào. Hãy chuyển từng công việc sang dự án phù hợp.',
       'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "Task" WHERE "projectId" IS NULL)
ON CONFLICT ("id") DO NOTHING;

-- 2. Ghi vào lịch sử (người thực hiện: hệ thống) để biết vì sao công việc nằm trong "Chung".
INSERT INTO "TaskActivity" ("id", "projectId", "taskId", "actorId", "kind", "subject", "changes", "createdAt")
SELECT 'mig-' || "id", 'task-project-general', "id", NULL, 'task.update', "title",
       '[{"field":"projectId","label":"Dự án","from":"","to":"Chung"}]'::jsonb, CURRENT_TIMESTAMP
FROM "Task" WHERE "projectId" IS NULL;

UPDATE "Task" SET "projectId" = 'task-project-general' WHERE "projectId" IS NULL;

-- 3. Bắt buộc có dự án; không xóa được dự án khi còn công việc (ON DELETE RESTRICT thay cho SET NULL).
ALTER TABLE "Task" DROP CONSTRAINT "Task_projectId_fkey";

ALTER TABLE "Task" ALTER COLUMN "projectId" SET NOT NULL;

ALTER TABLE "Task" ADD CONSTRAINT "Task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "TaskProject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
