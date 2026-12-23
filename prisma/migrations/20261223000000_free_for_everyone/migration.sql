-- Bỏ bán gói: khách nào cũng dùng được mọi tool. Quyền được tính khi đăng nhập; riêng Công việc và Tài liệu API còn được
-- tra trong bảng ToolAccess (danh sách người để giao việc, thêm vào tài liệu) nên bổ sung dòng còn thiếu cho khách cũ.
-- Không xóa dữ liệu gói / đơn hàng / thuê bao đã có.
INSERT INTO "ToolAccess" ("id", "userId", "tool", "role", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, u."id", t.tool,
       CASE WHEN u."workspaceRole" = 'OWNER' THEN 'ADMIN' WHEN t.tool = 'tasks' THEN 'MEMBER' ELSE 'EDITOR' END,
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User" u
JOIN "Workspace" w ON w."id" = u."workspaceId" AND w."kind" = 'CUSTOMER'
CROSS JOIN (VALUES ('tasks'), ('docs')) AS t(tool)
ON CONFLICT ("userId", "tool") DO NOTHING;
