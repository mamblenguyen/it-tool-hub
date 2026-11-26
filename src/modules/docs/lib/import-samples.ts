import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** Files under /samples that are published in the admin "Hướng dẫn import" page. The list is also the download whitelist. */
export const IMPORT_SAMPLES = [
  { file: "MAU-MODULE-CHUAN.openapi.yaml", id: "module-chuan", label: "Mẫu chuẩn 1 module (dùng mãi)", lang: "yaml", mime: "application/yaml", note: "Một file cho cả vòng đời module: 8 API cơ bản ở v1.0.0, quy tắc API mới / sửa lần 1 / sửa lần sau / gỡ và khung copy sẵn." },
  { file: "MAU-FILE-API.openapi.yaml", id: "openapi-yaml", label: "OpenAPI 3 · YAML", lang: "yaml", mime: "application/yaml", note: "Khuyên dùng. Có chú thích tiếng Việt từng dòng." },
  { file: "MAU-FILE-API.openapi.json", id: "openapi-json", label: "OpenAPI 3 · JSON", lang: "json", mime: "application/json", note: "Cùng nội dung bản YAML, dạng JSON (không có chú thích)." },
  { file: "MAU-FILE-API.swagger2.yaml", id: "swagger2", label: "Swagger 2.0 · YAML", lang: "yaml", mime: "application/yaml", note: "Dành cho hệ thống còn xuất Swagger 2.0 (có chú thích)." },
  { file: "365home-user.openapi.yaml", id: "example", label: "Ví dụ thật (365Home user)", lang: "yaml", mime: "application/yaml", note: "Module người dùng đã viết hoàn chỉnh, 13 endpoint." },
] as const;

/** The everyday flow: a module's first version, then an update file with a higher version (like 365home v1 → v2). */
export const UPDATE_SAMPLES = [
  { file: "MAU-CAP-NHAT-1-v1-ban-dau.openapi.yaml", id: "cn1", label: "v1 · Bản ban đầu của module", lang: "yaml", mime: "application/yaml", note: "Import đầu tiên: 3 endpoint hợp đồng ở v1.0.0." },
  { file: "MAU-CAP-NHAT-2-v2-cap-nhat.openapi.yaml", id: "cn2", label: "v2 · File cập nhật", lang: "yaml", mime: "application/yaml", note: "version 2.0.0, cùng tag: 3 endpoint cập nhật (1 breaking) + 2 endpoint mới cùng module." },
] as const;

/** Five files to import one after another: they show every case of module / version detection (see the guide, mục 9). */
export const VERSION_SAMPLES = [
  { file: "MAU-PHIEN-BAN-1-ban-dau.openapi.yaml", id: "pb1", label: "1 · Bản đầu (v1.0.0)", lang: "yaml", mime: "application/yaml", note: "Module mới, 5 endpoint ở v1.0.0." },
  { file: "MAU-PHIEN-BAN-2-them-moi-va-cap-nhat.openapi.yaml", id: "pb2", label: "2 · Thêm mới + cập nhật (v1.1.0)", lang: "yaml", mime: "application/yaml", note: "2 mới, 2 cập nhật (1 breaking), 1 không đổi. Có ghi chú x-changes." },
  { file: "MAU-PHIEN-BAN-3-deprecated-va-go-bo.openapi.yaml", id: "pb3", label: "3 · Deprecated + gỡ bỏ (v1.2.0)", lang: "yaml", mime: "application/yaml", note: "deprecated: true, x-removed: true, bỏ field response (breaking)." },
  { file: "MAU-PHIEN-BAN-4-sua-nho-giu-version.openapi.yaml", id: "pb4", label: "4 · Sửa nhỏ, quên tăng version", lang: "yaml", mime: "application/yaml", note: "File vẫn ghi 1.2.0 → hệ thống tự đặt v1.2.1." },
  { file: "MAU-PHIEN-BAN-5-nhieu-module-mot-file.openapi.yaml", id: "pb5", label: "5 · Nhiều module, mỗi module một version", lang: "yaml", mime: "application/yaml", note: "x-version ở tag và ở từng endpoint." },
] as const;

export type ImportSample = (typeof IMPORT_SAMPLES)[number] | (typeof VERSION_SAMPLES)[number] | (typeof UPDATE_SAMPLES)[number];

const dir = () => path.join(process.cwd(), "samples");

export function findSample(file: string): ImportSample | undefined {
  return [...IMPORT_SAMPLES, ...UPDATE_SAMPLES, ...VERSION_SAMPLES].find((s) => s.file === file);
}

/** Only whitelisted names are ever read, so a request can not escape the samples folder. */
export async function readSample(sample: ImportSample): Promise<string> {
  return readFile(path.join(dir(), sample.file), "utf8");
}

export async function readGuide(): Promise<string> {
  return readFile(path.join(dir(), "HUONG-DAN-VIET-FILE-API.md"), "utf8");
}
