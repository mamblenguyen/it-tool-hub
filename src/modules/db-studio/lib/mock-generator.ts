import type { ColumnDefinition, MockFieldSpec, MockFieldType, SchemaModel, TableDefinition } from "./types";

/* ═══════════════════════════════════════════════════════════════
   Field type catalogue (used by the UI dropdowns)
   ═══════════════════════════════════════════════════════════════ */
export const MOCK_FIELD_GROUPS: { group: string; types: { value: MockFieldType; label: string }[] }[] = [
  {
    group: "Định danh & khoá",
    types: [
      { value: "id", label: "ID tự tăng (1, 2, 3...)" },
      { value: "uuid", label: "UUID v4" },
      { value: "cuid", label: "CUID (Prisma cuid())" },
      { value: "fk_int", label: "Khoá ngoại số (1..N)" },
    ],
  },
  {
    group: "Con người & liên hệ",
    types: [
      { value: "name_vi", label: "Họ và tên (Việt Nam)" },
      { value: "name_en", label: "Họ và tên (English)" },
      { value: "username", label: "Username" },
      { value: "email", label: "Email" },
      { value: "phone_vn", label: "Số điện thoại VN" },
      { value: "gender", label: "Giới tính (Nam / Nữ)" },
      { value: "role", label: "Vai trò (ADMIN, USER...)" },
    ],
  },
  {
    group: "Tổ chức & địa điểm",
    types: [
      { value: "company", label: "Tên công ty" },
      { value: "province_vn", label: "Tỉnh / Thành phố VN" },
      { value: "address", label: "Địa chỉ VN" },
      { value: "country", label: "Quốc gia" },
    ],
  },
  {
    group: "Văn bản",
    types: [
      { value: "title", label: "Tiêu đề / Tên mục" },
      { value: "product", label: "Tên sản phẩm" },
      { value: "slug", label: "Slug (theo tiêu đề)" },
      { value: "word", label: "Từ ngắn" },
      { value: "sentence", label: "Câu mô tả ngắn" },
      { value: "paragraph", label: "Đoạn văn (nội dung dài)" },
      { value: "code", label: "Mã (ABC-1001)" },
      { value: "status", label: "Trạng thái (ACTIVE, PENDING...)" },
      { value: "enum", label: "Enum (danh sách giá trị)" },
    ],
  },
  {
    group: "Web & kỹ thuật",
    types: [
      { value: "url", label: "URL" },
      { value: "image_url", label: "URL ảnh" },
      { value: "url_path", label: "Đường dẫn API (/api/v1/...)" },
      { value: "http_method", label: "HTTP method" },
      { value: "http_status", label: "HTTP status code" },
      { value: "ip", label: "Địa chỉ IP" },
      { value: "user_agent", label: "User-Agent" },
      { value: "password_hash", label: "Mật khẩu đã hash (bcrypt)" },
      { value: "token", label: "Token / Hash (hex)" },
      { value: "semver", label: "Phiên bản (1.2.3)" },
      { value: "locale", label: "Ngôn ngữ (vi-VN)" },
      { value: "mime_type", label: "MIME type" },
      { value: "file_name", label: "Tên file" },
      { value: "color", label: "Mã màu (#hex)" },
      { value: "currency", label: "Tiền tệ (VND, USD)" },
    ],
  },
  {
    group: "Số",
    types: [
      { value: "integer", label: "Số nguyên (1 – 1000)" },
      { value: "small_int", label: "Số nhỏ (1 – 10)" },
      { value: "sequence", label: "Thứ tự (0, 1, 2...)" },
      { value: "count", label: "Số lượng / lượt xem" },
      { value: "rating", label: "Đánh giá (1 – 5)" },
      { value: "percent", label: "Phần trăm (0 – 100)" },
      { value: "age", label: "Tuổi (18 – 65)" },
      { value: "year", label: "Năm" },
      { value: "decimal", label: "Số thập phân" },
      { value: "price_vnd", label: "Giá VND" },
      { value: "price_usd", label: "Giá USD" },
      { value: "file_size", label: "Dung lượng file (bytes)" },
      { value: "latitude", label: "Vĩ độ (VN)" },
      { value: "longitude", label: "Kinh độ (VN)" },
    ],
  },
  { group: "Logic", types: [{ value: "boolean", label: "Boolean (true / false)" }] },
  {
    group: "Ngày giờ",
    types: [
      { value: "created_at", label: "Thời điểm tạo (trong 1 năm qua)" },
      { value: "updated_at", label: "Thời điểm cập nhật (sau createdAt)" },
      { value: "date_recent", label: "Thời điểm gần đây (sau createdAt)" },
      { value: "date_future", label: "Thời điểm tương lai (hết hạn)" },
      { value: "date_past", label: "Ngày trong quá khứ (YYYY-MM-DD)" },
      { value: "birthday", label: "Ngày sinh" },
    ],
  },
  {
    group: "Cấu trúc",
    types: [
      { value: "json", label: "JSON object" },
      { value: "json_array", label: "Mảng (tags)" },
      { value: "null", label: "Luôn NULL" },
    ],
  },
];

export const MOCK_FIELD_TYPES = MOCK_FIELD_GROUPS.flatMap((g) => g.types);

/* ═══════════════════════════════════════════════════════════════
   Sample data
   ═══════════════════════════════════════════════════════════════ */
const VI_FAMILY = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"];
const VI_MIDDLE = ["Văn", "Thị", "Đức", "Thành", "Hữu", "Minh", "Quốc", "Gia", "Thanh", "Ngọc", "Tuấn", "Bảo", "Xuân"];
const VI_GIVEN = ["An", "Bình", "Cường", "Dũng", "Hà", "Hùng", "Huy", "Khoa", "Linh", "Minh", "Nam", "Phúc", "Quân", "Sơn", "Thắng", "Trang", "Tú", "Việt", "Yến", "Lan"];
const EN_FIRST = ["James", "John", "Robert", "Michael", "William", "David", "Thomas", "Emma", "Olivia", "Sophia", "Ava", "Isabella", "Mia", "Lucas", "Henry"];
const EN_LAST = ["Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Martinez", "Wilson", "Anderson", "Taylor", "Thomas"];

const PROVINCES = [
  "Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Hải Phòng", "Cần Thơ", "Bình Dương", "Đồng Nai", "Quảng Ninh",
  "Bắc Ninh", "Khánh Hòa", "Lâm Đồng", "Thừa Thiên Huế", "Bà Rịa - Vũng Tàu", "Kiên Giang", "An Giang",
];
const STREETS = ["Nguyễn Huệ", "Lê Lợi", "Trần Hưng Đạo", "Hai Bà Trưng", "Phan Chu Trinh", "Điện Biên Phủ", "Lý Thường Kiệt", "Võ Nguyên Giáp", "Nguyễn Thị Minh Khai", "Cách Mạng Tháng 8"];
const COUNTRIES = ["Việt Nam", "Nhật Bản", "Hàn Quốc", "Singapore", "Hoa Kỳ", "Đức", "Úc", "Pháp"];
const COUNTRY_CODES = ["VN", "JP", "KR", "SG", "US", "DE", "AU", "FR"];
const COMPANIES = [
  "Tập đoàn Công nghệ 365", "FPT Software", "Viettel Telecom", "VNG Corporation", "VNPT",
  "VinAI Research", "MoMo Fintech", "Zalo Group", "NextTech Global", "TopCV Vietnam",
];
const PRODUCTS = [
  "Bàn phím cơ không dây", "Chuột công thái học Wireless", "Màn hình 27 inch 4K IPS", "Tai nghe chống ồn Bluetooth",
  "Ổ cứng SSD NVMe 1TB", "Laptop Developer Edition 32GB RAM", "Ghế công thái học Ergonomic", "Hub Type-C 8-in-1",
  "Webcam Full HD 1080p", "Giá đỡ màn hình kép",
];
const TITLE_A = ["Hướng dẫn", "Giới thiệu", "Tài liệu", "Cấu hình", "Triển khai", "Tối ưu", "Bảo mật", "Quản lý", "Tích hợp", "Kiểm thử"];
const TITLE_B = [
  "API xác thực", "hệ thống thanh toán", "cơ sở dữ liệu", "Docker", "Kubernetes", "Next.js", "CI/CD",
  "người dùng", "phân quyền", "báo cáo", "webhook", "bộ nhớ đệm Redis", "tìm kiếm toàn văn",
];
const SENTENCES = [
  "Tài liệu này mô tả cách thiết lập môi trường phát triển cục bộ.",
  "Tính năng giúp đội ngũ theo dõi tiến độ công việc theo thời gian thực.",
  "Phiên bản mới cải thiện hiệu năng và sửa một số lỗi nhỏ.",
  "Hướng dẫn từng bước kèm ví dụ minh hoạ cụ thể.",
  "Endpoint trả về danh sách bản ghi có hỗ trợ phân trang.",
  "Cấu hình mặc định phù hợp cho hầu hết các dự án.",
  "Người dùng cần đăng nhập trước khi thực hiện thao tác này.",
  "Dữ liệu được đồng bộ tự động mỗi 5 phút.",
  "Hỗ trợ xuất báo cáo dưới dạng CSV và PDF.",
  "Mọi thay đổi đều được ghi lại trong nhật ký kiểm toán.",
  "Giao diện được tối ưu cho cả máy tính và điện thoại.",
  "Vui lòng kiểm tra lại quyền truy cập trước khi triển khai.",
];
const WORDS = ["alpha", "beta", "core", "nova", "orion", "atlas", "phoenix", "zenith", "pulse", "vertex", "nimbus", "quantum"];
const TAGS = ["nextjs", "react", "api", "docker", "security", "database", "devops", "typescript", "testing", "performance"];
const STATUSES = ["ACTIVE", "INACTIVE", "PENDING", "COMPLETED", "PROCESSING", "CANCELLED"];
const ROLES = ["ADMIN", "EDITOR", "USER", "VIEWER"];
const TYPE_OPTIONS = ["DEFAULT", "STANDARD", "PREMIUM", "CUSTOM"];
/** Name token → plausible enum values for String columns that are really enums */
const ENUM_HINTS: Record<string, string[]> = {
  action: ["CREATE", "UPDATE", "DELETE", "LOGIN", "LOGOUT"],
  event: ["CREATE", "UPDATE", "DELETE", "VIEW"],
  visibility: ["PUBLIC", "PRIVATE", "INTERNAL"],
  source: ["WEB", "MOBILE", "API", "IMPORT"],
  channel: ["EMAIL", "SMS", "PUSH", "IN_APP"],
  priority: ["LOW", "MEDIUM", "HIGH", "URGENT"],
  level: ["INFO", "WARN", "ERROR"],
  severity: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
  plan: ["FREE", "PRO", "TEAM", "ENTERPRISE"],
  tier: ["FREE", "PRO", "ENTERPRISE"],
  scope: ["READ", "WRITE", "ADMIN"],
  type: TYPE_OPTIONS,
  kind: TYPE_OPTIONS,
  category: ["GENERAL", "TECH", "BUSINESS", "DESIGN"],
};
const HTTP_METHODS = ["GET", "GET", "POST", "PUT", "PATCH", "DELETE"];
const HTTP_STATUSES = [200, 200, 200, 201, 204, 400, 401, 403, 404, 409, 422, 500];
const API_PATHS = ["/api/v1/users", "/api/v1/users/{id}", "/api/v1/orders", "/api/v1/products/{id}", "/api/v1/auth/login", "/api/v1/documents", "/api/v1/search", "/api/v1/files/upload"];
const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  "Mozilla/5.0 (X11; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0",
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36",
];
const LOCALES = ["vi-VN", "en-US", "ja-JP", "ko-KR", "fr-FR"];
const MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf", "text/plain", "application/json", "video/mp4"];
const FILE_EXT: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/pdf": "pdf",
  "text/plain": "txt", "application/json": "json", "video/mp4": "mp4",
};
const CURRENCIES = ["VND", "USD", "EUR", "JPY"];
const EMAIL_DOMAINS = ["gmail.com", "outlook.com", "it-tool-hub.vn", "company.com"];
const IP_PREFIX = [14, 27, 42, 103, 113, 115, 116, 171, 183, 203];

/* ═══════════════════════════════════════════════════════════════
   Random helpers
   ═══════════════════════════════════════════════════════════════ */
const rand = (min: number, max: number) => Math.floor(min + Math.random() * (max - min + 1));
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
const hex = (len: number) => Array.from({ length: len }, () => "0123456789abcdef"[rand(0, 15)]).join("");
const DAY = 86_400_000;

function toAscii(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

export function slugify(s: string): string {
  return toAscii(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function uuidV4(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function cuid(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  return "c" + Array.from({ length: 24 }, () => chars[rand(0, chars.length - 1)]).join("");
}

function bcryptHash(): string {
  const chars = "./ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return "$2b$10$" + Array.from({ length: 53 }, () => chars[rand(0, chars.length - 1)]).join("");
}

/* ═══════════════════════════════════════════════════════════════
   Value generation
   ═══════════════════════════════════════════════════════════════ */
export type MockValue = string | number | boolean | null | MockValue[] | { [key: string]: MockValue };
export type GeneratedRow = Record<string, MockValue>;

type RowContext = {
  /** Values already generated for this row */
  row?: GeneratedRow;
  /** Spec list of the row (to find related columns such as createdAt / name / title) */
  specs?: MockFieldSpec[];
  /** Total number of rows being generated */
  count?: number;
};

function findRowValue(ctx: RowContext, types: MockFieldType[]): MockValue | undefined {
  if (!ctx.row || !ctx.specs) return undefined;
  for (const t of types) {
    const spec = ctx.specs.find((s) => s.type === t && ctx.row![s.name] != null);
    if (spec) return ctx.row[spec.name];
  }
  return undefined;
}

function createdTime(ctx: RowContext): number | undefined {
  const v = findRowValue(ctx, ["created_at"]);
  return typeof v === "string" ? Date.parse(v) : undefined;
}

/** Types that depend on other values of the same row — generated in a second pass */
const DEPENDENT_TYPES = new Set<MockFieldType>(["email", "username", "slug", "updated_at", "date_recent", "date_future", "file_name"]);

export function generateFieldValue(
  type: MockFieldType,
  index: number,
  ctx: RowContext = {},
  options?: string[]
): MockValue {
  switch (type) {
    /* Identifiers */
    case "id":
      return index + 1;
    case "uuid":
      return uuidV4();
    case "cuid":
      return cuid();
    case "fk_int":
      return rand(1, Math.max(5, ctx.count ?? 20));

    /* People */
    case "name_vi":
      return `${pick(VI_FAMILY)} ${pick(VI_MIDDLE)} ${pick(VI_GIVEN)}`;
    case "name_en":
      return `${pick(EN_FIRST)} ${pick(EN_LAST)}`;
    case "username": {
      const name = findRowValue(ctx, ["name_vi", "name_en"]);
      if (typeof name === "string") {
        const parts = slugify(name).split("-");
        return `${parts[parts.length - 1]}.${parts[0]}${index + 1}`;
      }
      return `${pick(WORDS)}_${index + 1}`;
    }
    case "email": {
      const name = findRowValue(ctx, ["name_vi", "name_en"]);
      const local = typeof name === "string" ? slugify(name).replace(/-/g, ".") : "user";
      return `${local}${index + 1}@${pick(EMAIL_DOMAINS)}`;
    }
    case "phone_vn": {
      const prefix = pick(["090", "091", "098", "097", "038", "039", "070", "079", "089"]);
      return `${prefix}${String(rand(0, 9_999_999)).padStart(7, "0")}`;
    }
    case "gender":
      return pick(["Nam", "Nữ"]);
    case "role":
      return pick(options?.length ? options : ROLES);

    /* Places & orgs */
    case "company":
      return pick(COMPANIES);
    case "province_vn":
      return pick(PROVINCES);
    case "address":
      return `Số ${rand(1, 500)} đường ${pick(STREETS)}, ${pick(PROVINCES)}`;
    case "country":
      return pick(options?.length ? options : COUNTRIES);

    /* Text */
    case "title":
      return `${pick(TITLE_A)} ${pick(TITLE_B)}`;
    case "product":
      return pick(PRODUCTS);
    case "slug": {
      const base = findRowValue(ctx, ["title", "product", "name_vi", "name_en", "company"]);
      return `${typeof base === "string" ? slugify(base) : pick(WORDS)}-${index + 1}`;
    }
    case "word":
      return pick(WORDS);
    case "sentence":
      return pick(SENTENCES);
    case "paragraph":
      return [...SENTENCES].sort(() => Math.random() - 0.5).slice(0, rand(2, 4)).join(" ");
    case "code":
      return `${String.fromCharCode(rand(65, 90), rand(65, 90), rand(65, 90))}-${1000 + index + 1}`;
    case "status":
      return pick(options?.length ? options : STATUSES);
    case "enum":
      return pick(options?.length ? options : TYPE_OPTIONS);

    /* Web & tech */
    case "url":
      return `https://${pick(["example.com", "it-tool-hub.vn", "docs.example.com"])}/${slugify(`${pick(TITLE_A)} ${pick(TITLE_B)}`)}`;
    case "image_url":
      return `https://picsum.photos/seed/${hex(6)}/800/600`;
    case "url_path":
      return pick(API_PATHS);
    case "http_method":
      return pick(HTTP_METHODS);
    case "http_status":
      return pick(HTTP_STATUSES);
    case "ip":
      return `${pick(IP_PREFIX)}.${rand(0, 255)}.${rand(0, 255)}.${rand(1, 254)}`;
    case "user_agent":
      return pick(USER_AGENTS);
    case "password_hash":
      return bcryptHash();
    case "token":
      return hex(64);
    case "semver":
      return `${rand(0, 3)}.${rand(0, 20)}.${rand(0, 30)}`;
    case "locale":
      return pick(LOCALES);
    case "mime_type":
      return pick(MIME_TYPES);
    case "file_name": {
      const mime = findRowValue(ctx, ["mime_type"]);
      const ext = typeof mime === "string" && FILE_EXT[mime] ? FILE_EXT[mime] : pick(["png", "jpg", "pdf", "docx"]);
      return `${pick(WORDS)}-${index + 1}.${ext}`;
    }
    case "color":
      return `#${hex(6)}`;
    case "currency":
      return pick(CURRENCIES);

    /* Numbers */
    case "integer":
      return rand(1, 1000);
    case "small_int":
      return rand(1, 10);
    case "sequence":
      return index;
    case "count":
      return Math.random() < 0.15 ? 0 : Math.floor(Math.pow(Math.random(), 2) * 5000);
    case "rating":
      return rand(1, 5);
    case "percent":
      return rand(0, 100);
    case "age":
      return rand(18, 65);
    case "year":
      return rand(2000, new Date().getFullYear());
    case "decimal":
      return Math.round(Math.random() * 100_000) / 100;
    case "price_vnd":
      return rand(50, 15_000) * 1000;
    case "price_usd":
      return Math.round((10 + Math.random() * 990) * 100) / 100;
    case "file_size":
      return rand(1_024, 10 * 1_048_576);
    case "latitude":
      return Math.round((8.5 + Math.random() * 14.9) * 1e6) / 1e6;
    case "longitude":
      return Math.round((102.1 + Math.random() * 7.4) * 1e6) / 1e6;

    /* Boolean */
    case "boolean":
      return Math.random() > 0.3;

    /* Dates — kept consistent within a row (created ≤ updated ≤ now) */
    case "created_at":
      return new Date(Date.now() - rand(1, 365 * DAY)).toISOString();
    case "updated_at":
    case "date_recent": {
      const created = createdTime(ctx);
      const now = Date.now();
      if (created !== undefined && !Number.isNaN(created)) {
        return new Date(created + Math.random() * (now - created)).toISOString();
      }
      return new Date(now - rand(0, 30 * DAY)).toISOString();
    }
    case "date_future": {
      const created = createdTime(ctx);
      const base = created !== undefined && !Number.isNaN(created) ? Math.max(created, Date.now()) : Date.now();
      return new Date(base + rand(1 * DAY, 30 * DAY)).toISOString();
    }
    case "date_past":
      return new Date(Date.now() - rand(30 * DAY, 4 * 365 * DAY)).toISOString().slice(0, 10);
    case "birthday":
      return new Date(Date.UTC(rand(1965, 2006), rand(0, 11), rand(1, 28))).toISOString().slice(0, 10);

    /* Structured */
    case "json":
      return pick<{ [key: string]: MockValue }>([
        { theme: pick(["light", "dark"]), language: pick(["vi", "en"]), notifications: Math.random() > 0.5 },
        { source: pick(["web", "mobile", "api"]), version: `${rand(1, 3)}.${rand(0, 9)}`, retries: rand(0, 3) },
        { key: pick(WORDS), value: rand(1, 100), enabled: Math.random() > 0.3 },
      ]);
    case "json_array": {
      const n = rand(1, 4);
      return [...new Set(Array.from({ length: n }, () => pick(TAGS)))];
    }
    case "null":
      return null;
    default:
      return `Value ${index + 1}`;
  }
}

/* ═══════════════════════════════════════════════════════════════
   Type detection (column type first, then the column name)
   ═══════════════════════════════════════════════════════════════ */
type ColumnKind = "int" | "float" | "bool" | "date" | "datetime" | "json" | "uuid" | "bytes" | "text" | "string" | "array" | "enum";

export function columnKind(col: ColumnDefinition): ColumnKind {
  if (col.enumValues?.length) return "enum";
  const raw = col.type.toUpperCase().trim();
  if (raw.endsWith("[]")) return "array";
  const t = raw.replace(/\(.*\)/, "").trim();
  if (/^TINYINT$/.test(t) && /\(\s*1\s*\)/.test(raw)) return "bool";
  if (/^(BOOL|BOOLEAN|BIT)$/.test(t)) return "bool";
  if (/^(TINYINT|SMALLINT|MEDIUMINT|INT|INTEGER|BIGINT|INT2|INT4|INT8|SERIAL|SMALLSERIAL|BIGSERIAL|SERIAL4|SERIAL8|YEAR)$/.test(t)) return "int";
  if (/^(FLOAT|DOUBLE|REAL|DECIMAL|NUMERIC|NUMBER|MONEY|SMALLMONEY)/.test(t)) return "float";
  if (t === "DATE") return "date";
  if (/^(DATETIME|TIMESTAMP|TIMESTAMPTZ|TIME|DATETIME2|SMALLDATETIME|DATETIMEOFFSET)/.test(t)) return "datetime";
  if (/^JSONB?$/.test(t)) return "json";
  if (/^(UUID|UNIQUEIDENTIFIER)$/.test(t)) return "uuid";
  if (/^(BYTES|BLOB|BYTEA|BINARY|VARBINARY|LONGBLOB)$/.test(t)) return "bytes";
  if (/^(TEXT|LONGTEXT|MEDIUMTEXT|TINYTEXT|CLOB|NTEXT)$/.test(t)) return "text";
  return "string";
}

function tokenize(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

const PERSON_TABLES = /(user|customer|member|author|employee|staff|person|people|profile|contact|student|teacher|account|admin|client|patient)/i;
const PRODUCT_TABLES = /(product|item|goods|sku)/i;
const COMPANY_TABLES = /(company|organi[sz]ation|org|tenant|vendor|supplier|brand)/i;

function idTypeFor(col: ColumnDefinition): MockFieldType {
  const kind = columnKind(col);
  if (kind === "int") return "id";
  const def = (col.defaultValue ?? "").toLowerCase();
  if (def.includes("cuid")) return "cuid";
  return "uuid";
}

function detectSpec(col: ColumnDefinition, table: TableDefinition, model?: SchemaModel): MockFieldSpec {
  const tokens = tokenize(col.name);
  const joined = tokens.join("");
  const has = (...words: string[]) => words.some((w) => tokens.includes(w));
  const last = tokens[tokens.length - 1] ?? "";
  const kind = columnKind(col);
  const spec = (type: MockFieldType, extra: Partial<MockFieldSpec> = {}): MockFieldSpec => ({ name: col.name, type, ...extra });

  /* Keys */
  if (col.isPrimary) return spec(idTypeFor(col));
  if (col.isForeignKey) {
    const target = model?.tables.find((t) => t.name.toLowerCase() === col.foreignTable?.toLowerCase());
    const targetCol =
      target?.columns.find((c) => c.name.toLowerCase() === col.foreignColumn?.toLowerCase()) ??
      target?.columns.find((c) => c.isPrimary);
    const isSelf = target?.name === table.name;
    let type: MockFieldType;
    if (targetCol) {
      const t = idTypeFor(targetCol);
      type = t === "id" ? "fk_int" : t;
    } else {
      type = kind === "int" ? "fk_int" : "uuid";
    }
    return spec(type, isSelf ? { nullable: true } : {});
  }
  if (kind === "enum") return spec(has("status", "state") ? "status" : has("role") ? "role" : "enum", { options: col.enumValues });
  if (kind === "uuid") return spec("uuid");
  if (kind === "bool") return spec("boolean");
  if (kind === "array") return spec("json_array");
  if (kind === "bytes") return spec("token");

  /* Date & time */
  if (kind === "date" || kind === "datetime") {
    if (has("birth", "dob", "birthday", "birthdate")) return spec("birthday");
    if (kind === "date") return spec(has("expires", "expiry", "expiration", "due", "deadline", "until", "end") ? "date_future" : "date_past");
    if (has("created", "inserted", "registered", "joined", "signup")) return spec("created_at");
    if (has("updated", "modified", "edited", "changed")) return spec("updated_at");
    if (has("expires", "expire", "expiry", "expiration", "due", "deadline", "until", "end", "ends", "scheduled"))
      return spec("date_future");
    const optional = has("deleted", "archived", "published", "last", "verified", "completed", "canceled", "cancelled", "read", "revoked", "resolved");
    return spec("date_recent", optional && col.isNullable ? { nullable: true } : {});
  }

  /* Integers */
  if (kind === "int") {
    if (last === "id" && tokens.length > 1) return spec("fk_int");
    if (has("position", "order", "sort", "sortorder", "index", "idx", "rank", "seq", "sequence", "ordinal")) return spec("sequence");
    if (has("age")) return spec("age");
    if (has("year")) return spec("year");
    if (has("rating", "stars", "star")) return spec("rating");
    if (has("percent", "percentage", "progress", "discount", "score")) return spec("percent");
    if ((has("status") && has("code", "http")) || joined === "statuscode" || joined === "httpstatus") return spec("http_status");
    if (has("price", "amount", "cost", "fee", "salary", "balance", "revenue", "subtotal", "total")) return spec("price_vnd");
    if (has("size", "bytes", "filesize")) return spec("file_size");
    if (has("count", "qty", "quantity", "views", "likes", "stock", "downloads", "clicks", "attempts", "hits", "votes")) return spec("count");
    if (has("version", "revision", "level", "step", "retries", "retry", "depth")) return spec("small_int");
    return spec("integer");
  }

  /* Decimals */
  if (kind === "float") {
    if (has("lat", "latitude")) return spec("latitude");
    if (has("lng", "lon", "long", "longitude")) return spec("longitude");
    if (has("rating", "stars")) return spec("rating");
    if (has("percent", "percentage", "rate", "progress", "discount")) return spec("percent");
    if (has("price", "amount", "cost", "fee", "salary", "balance", "revenue", "subtotal", "total")) return spec("price_vnd");
    return spec("decimal");
  }

  /* JSON */
  if (kind === "json") {
    if (has("tags", "keywords", "labels", "categories", "list", "items", "scopes", "permissions")) return spec("json_array");
    return spec("json");
  }

  /* Strings / text */
  if (has("email", "mail")) return spec("email");
  if (has("password", "passwd", "pwd")) return spec("password_hash");
  if (joined.includes("useragent")) return spec("user_agent");
  if (has("hash", "token", "secret", "apikey", "signature", "nonce", "salt", "otp", "checksum", "fingerprint") || (has("key") && tokens.length > 1))
    return spec("token");
  if (has("phone", "tel", "mobile", "hotline", "fax")) return spec("phone_vn");
  if (has("ip") || joined === "ipaddress") return spec("ip");
  if (has("username", "login", "handle", "nickname") || (has("user") && has("name"))) return spec("username");
  if (has("slug")) return spec("slug");
  if (has("image", "avatar", "photo", "thumbnail", "thumb", "logo", "cover", "banner", "icon", "picture", "img", "og"))
    return spec("image_url");
  if (has("url", "link", "website", "href", "homepage", "canonical", "webhook", "callback", "redirect", "uri")) return spec("url");
  if (has("path", "route", "endpoint", "pathname")) return spec("url_path");
  if (has("method") && (tokens.length === 1 || has("http", "request"))) return spec("http_method");
  if (has("address", "street")) return spec("address");
  if (has("city", "province", "district")) return spec("province_vn");
  if (has("country")) return spec("country", has("code", "iso") ? { options: COUNTRY_CODES } : {});
  if (has("gender", "sex")) return spec("gender");
  if (has("company", "organization", "organisation", "employer", "brand", "vendor", "supplier")) return spec("company");
  if (has("role")) return spec("role");
  if (has("status", "state")) return spec("status");
  if (has("version", "semver")) return spec("semver");
  if (has("locale", "lang", "language")) return spec("locale");
  if (has("mime", "mimetype") || joined === "contenttype") return spec("mime_type");
  if ((has("file") && has("name")) || has("filename", "attachment")) return spec("file_name");
  if (has("color", "colour")) return spec("color");
  if (has("currency")) return spec("currency");
  if (has("method")) return spec("http_method");
  if (has("code", "sku", "ref", "reference")) return spec("code");
  for (const [word, options] of Object.entries(ENUM_HINTS)) {
    if (has(word)) return spec("enum", { options });
  }
  if (has("tags", "keywords", "labels")) return spec("json_array");
  if (has("schema", "spec", "config", "payload", "data", "meta", "metadata", "settings", "params", "headers") && kind !== "text" && !has("content"))
    return spec("json");
  if (has("title", "subject", "headline", "heading", "label")) return spec("title");
  if (has("description", "summary", "excerpt", "bio", "about", "note", "notes", "comment", "message", "reason", "caption", "subtitle", "abstract", "detail", "details", "remark", "feedback", "query", "answer", "question"))
    return spec("sentence");
  if (has("content", "body", "text", "html", "markdown", "md")) return spec("paragraph");
  if (has("product", "item")) return spec("product");
  if (has("name") || has("fullname", "displayname")) {
    if (has("first", "last", "full", "display", "author", "owner", "contact", "customer", "fullname", "displayname")) return spec("name_vi");
    if (PERSON_TABLES.test(table.name)) return spec("name_vi");
    if (PRODUCT_TABLES.test(table.name)) return spec("product");
    if (COMPANY_TABLES.test(table.name)) return spec("company");
    return spec("title");
  }
  return spec(kind === "text" ? "paragraph" : "word");
}

/**
 * Pick a sensible generator for every column. Pass the whole model so foreign keys can
 * mirror the referenced primary key (Int → 1..N, String → uuid / cuid).
 */
export function autoDetectFieldSpec(table: TableDefinition, model?: SchemaModel): MockFieldSpec[] {
  return table.columns.map((col) => detectSpec(col, table, model));
}

/* ═══════════════════════════════════════════════════════════════
   Row generation
   ═══════════════════════════════════════════════════════════════ */
const NULL_RATE = 0.2;

function generateRow(
  specs: MockFieldSpec[],
  index: number,
  count: number,
  overrides: (spec: MockFieldSpec) => MockValue | undefined = () => undefined
): GeneratedRow {
  const row: GeneratedRow = {};
  const ctx: RowContext = { row, specs, count };
  // Pass 1: independent values; pass 2: values derived from others (email ← name, updatedAt ← createdAt …)
  for (const pass of [false, true]) {
    for (const spec of specs) {
      if (DEPENDENT_TYPES.has(spec.type) !== pass) continue;
      const forced = overrides(spec);
      if (forced !== undefined) row[spec.name] = forced;
      else if (spec.nullable && Math.random() < NULL_RATE) row[spec.name] = null;
      else row[spec.name] = generateFieldValue(spec.type, index, ctx, spec.options);
    }
  }
  // Keep the original column order
  return Object.fromEntries(specs.map((s) => [s.name, row[s.name]]));
}

export function generateMockRows(specs: MockFieldSpec[], count: number): GeneratedRow[] {
  return Array.from({ length: count }, (_, i) => generateRow(specs, i, count));
}

export type TableMockData = { table: string; specs: MockFieldSpec[]; rows: GeneratedRow[] };

/**
 * Generate rows for every table in FK order — foreign keys always point to rows that exist
 * (parents are generated first; self references point to earlier rows of the same table).
 */
export function generateRelationalMockData(model: SchemaModel, rowCount: number): TableMockData[] {
  const ordered = topologicalSort(model);
  const generated = new Map<string, GeneratedRow[]>();
  const result: TableMockData[] = [];

  for (const table of ordered) {
    const specs = autoDetectFieldSpec(table, model);
    const fkCols = new Map(
      table.columns.filter((c) => c.isForeignKey && c.foreignTable).map((c) => [c.name, c] as const)
    );
    const rows: GeneratedRow[] = [];
    const tableKey = table.name.toLowerCase();

    for (let i = 0; i < rowCount; i++) {
      const row = generateRow(specs, i, rowCount, (spec) => {
        const col = fkCols.get(spec.name);
        if (!col) return undefined;
        const targetKey = col.foreignTable!.toLowerCase();
        const pool = targetKey === tableKey ? rows : generated.get(targetKey);
        if (!pool) return undefined; // cyclic reference: fall back to the generator
        const refCol =
          col.foreignColumn ??
          model.tables.find((t) => t.name.toLowerCase() === targetKey)?.columns.find((c) => c.isPrimary)?.name;
        const values = refCol ? pool.map((r) => r[refCol]).filter((v) => v != null) : [];
        if (targetKey === tableKey) {
          // Self reference (e.g. parentId): roots stay NULL
          return values.length && Math.random() > 0.4 ? pick(values) : null;
        }
        if (!values.length) return null;
        return pick(values);
      });
      rows.push(row);
    }

    generated.set(tableKey, rows);
    result.push({ table: table.name, specs, rows });
  }

  return result;
}

export function topologicalSort(model: SchemaModel): TableDefinition[] {
  const visited = new Set<string>();
  const result: TableDefinition[] = [];
  const tableMap = new Map(model.tables.map((t) => [t.name.toLowerCase(), t]));

  function visit(tableName: string) {
    const key = tableName.toLowerCase();
    if (visited.has(key)) return;
    visited.add(key);
    const table = tableMap.get(key);
    if (!table) return;
    for (const col of table.columns) {
      if (col.isForeignKey && col.foreignTable) visit(col.foreignTable);
    }
    result.push(table);
  }

  for (const t of model.tables) visit(t.name);
  return result;
}

/* ═══════════════════════════════════════════════════════════════
   Exporters
   ═══════════════════════════════════════════════════════════════ */
export function formatCell(v: MockValue): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export function exportAsSqlInsert(tableName: string, specs: MockFieldSpec[], rows: GeneratedRow[]): string {
  if (!rows.length) return "";
  const cols = specs.map((s) => s.name).join(", ");
  const valLines = rows.map((row) => {
    const vals = specs.map((s) => {
      const v = row[s.name];
      if (v === null || v === undefined) return "NULL";
      if (typeof v === "number") return v;
      if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
      const str = typeof v === "object" ? JSON.stringify(v) : v;
      return `'${str.replace(/'/g, "''")}'`;
    });
    return `  (${vals.join(", ")})`;
  });
  return `INSERT INTO ${tableName || "mock_table"} (${cols}) VALUES\n${valLines.join(",\n")};`;
}

export function exportAsJson(rows: GeneratedRow[]): string {
  return JSON.stringify(rows, null, 2);
}

export function exportAsCsv(specs: MockFieldSpec[], rows: GeneratedRow[]): string {
  if (!rows.length) return "";
  const header = specs.map((s) => `"${s.name.replace(/"/g, '""')}"`).join(",");
  const lines = rows.map((row) =>
    specs
      .map((s) => {
        const v = row[s.name];
        if (v === null || v === undefined) return "";
        if (typeof v === "number" || typeof v === "boolean") return v;
        const str = typeof v === "object" ? JSON.stringify(v) : v;
        return `"${str.replace(/"/g, '""')}"`;
      })
      .join(",")
  );
  return [header, ...lines].join("\n");
}

export function exportAsMarkdown(specs: MockFieldSpec[], rows: GeneratedRow[]): string {
  if (!rows.length) return "";
  const header = `| ${specs.map((s) => s.name).join(" | ")} |`;
  const sep = `| ${specs.map(() => "---").join(" | ")} |`;
  const lines = rows.map((row) => `| ${specs.map((s) => formatCell(row[s.name]).replace(/\|/g, "\\|")).join(" | ")} |`);
  return [header, sep, ...lines].join("\n");
}
