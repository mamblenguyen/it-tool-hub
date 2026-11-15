import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import YAML from "yaml";

const root = process.cwd();
const source = path.join(root, "samples", "API_TienLen.permissions.openapi.yaml");
const output14 = path.join(root, "samples", "API_TienLen.2026-11-14.points.openapi.yaml");
const output15 = path.join(root, "samples", "API_TienLen.2026-11-15.permissions.openapi.yaml");
const methods = ["get", "post", "put", "patch", "delete", "head", "options"];

const current = YAML.parse(readFileSync(source, "utf8"));
const clone = (value) => structuredClone(value);
const operations = (doc) => {
  const out = [];
  for (const [apiPath, item] of Object.entries(doc.paths ?? {})) {
    for (const method of methods) if (item?.[method]) out.push({ apiPath, method, operation: item[method] });
  }
  return out;
};

const stripAccessSection = (description) => {
  if (typeof description !== "string") return description;
  return description
    .replace(/\n*### Tài khoản và phân quyền[\s\S]*?(?=\n### |\n## |$)/g, "")
    .trimEnd();
};

// 14/11: đầy đủ contract sau thay đổi cộng/trừ điểm, trước lớp metadata quyền hiển thị trong Docs.
const points = clone(current);
points.info.version = "1.1.0";
points.info.title = "365 HOME API — Tiến lên miền Nam & điểm game — 14/11/2026";
for (const { apiPath, method, operation } of operations(points)) {
  operation.summary = String(operation.summary ?? "").replace(/^\[(CLIENT|SUPER_ADMIN)\]\s*/u, "");
  operation.description = stripAccessSection(operation.description);
  delete operation["x-changes"];
  if (method === "post" && apiPath === "/admin/games/points/adjust") {
    operation["x-changes"] = [
      "Thêm API để Super Admin cộng hoặc trừ điểm Tiến lên của khách hàng.",
      "Mỗi điều chỉnh lưu số dư sau giao dịch, ghi chú và người quản trị thực hiện.",
      "Số âm dùng để trừ điểm; hệ thống không cho số dư xuống dưới 0.",
    ];
  } else if (method === "get" && apiPath === "/games/points") {
    operation["x-changes"] = ["Bổ sung giao dịch loại adjust vào lịch sử điểm của khách và cho phép lọc theo loại này."];
  } else if (method === "get" && apiPath === "/admin/games/points/transactions") {
    operation["x-changes"] = ["Bổ sung lịch sử cộng/trừ điểm thủ công, người thực hiện và ghi chú điều chỉnh."];
  } else if (method === "get" && apiPath === "/admin/games/points/customers/{id}") {
    operation["x-changes"] = ["Bổ sung giao dịch điều chỉnh thủ công khi xem ví điểm của một khách hàng."];
  }
}

// 15/11: cùng contract, bổ sung marker quyền mà Docs hiểu và mô tả quyền chi tiết trên từng endpoint.
const permissions = clone(current);
permissions.info.version = "1.2.0";
permissions.info.title = "365 HOME API — Tiến lên miền Nam & điểm game — 15/11/2026";
for (const { apiPath, operation } of operations(permissions)) {
  const role = apiPath.startsWith("/admin/") ? "SUPER_ADMIN" : "CLIENT";
  operation["x-changes"] = [
    `Bổ sung nhãn phân quyền ${role} để Docs hiển thị đúng đối tượng được phép gọi API.`,
    `Làm rõ token và điều kiện truy cập của ${role === "CLIENT" ? "khách hàng" : "Super Admin"}; không thay đổi request/response nghiệp vụ.`,
  ];
}

const header = (date, purpose) => `# Bản OpenAPI đầy đủ ngày ${date}.\n# ${purpose}\n# Import theo thứ tự ngày 14/11 trước, ngày 15/11 sau để Docs dựng đúng lịch sử NEW / UPDATED / BREAKING.\n`;
writeFileSync(output14, header("14/11/2026", "Thay đổi điểm game: thêm API cộng/trừ điểm và cập nhật lịch sử giao dịch.") + YAML.stringify(points, { lineWidth: 0 }), "utf8");
writeFileSync(output15, header("15/11/2026", "Thay đổi tài liệu phân quyền: CLIENT và SUPER_ADMIN trên toàn bộ endpoint.") + YAML.stringify(permissions, { lineWidth: 0 }), "utf8");

console.log(output14);
console.log(output15);
