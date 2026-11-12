import { AudioLines, BarChart3, BookOpen, FileText, GitCompareArrows, Headphones, ImageIcon, Keyboard, Languages, SquareKanban, type LucideIcon } from "lucide-react";

/**
 * Danh sách tool của Hub. THÊM TOOL MỚI = thêm một mục ở đây (+ thư mục src/modules/<key>, route src/app/(hub)/<key>
 * và menu con trong src/components/shell/nav.ts).
 *
 * - `roles` xếp từ cao xuống thấp; vai trò đầu tiên là vai trò Super Admin nhận được trong tool.
 * - Quyền của người dùng trong tool lưu ở bảng ToolAccess (tool = key, role = value), không cần sửa database.
 */
export type ToolRole = { value: string; label: string; description: string };

export type ToolSettingField = {
  key: string;
  label: string;
  description?: string;
  placeholder?: string;
  secret?: boolean;
  type?: "text" | "password" | "url";
};

export type ToolDefinition = {
  key: string;
  name: string;
  description: string;
  /** Trang mở ra khi bấm vào tool ở trang chủ */
  href: string;
  icon: LucideIcon;
  /** Lớp màu nền cho icon ở trang chủ */
  accent: string;
  /** Nhóm hiển thị ở thanh bên trái và trang chủ: công cụ làm việc hay trò chơi luyện tập */
  category: ToolCategory;
  roles: readonly ToolRole[];
  /** Cài đặt lưu trữ theo tool, kiểm soát bởi Super Admin */
  settings?: readonly ToolSettingField[];
};

export type ToolCategory = "tool" | "game";
export const TOOL_CATEGORY_LABEL: Record<ToolCategory, string> = { tool: "Công cụ", game: "Trò chơi" };

export const TOOLS = [
  {
    key: "docs",
    category: "tool",
    name: "Tài liệu API",
    description: "Viết, duyệt và xuất bản tài liệu kỹ thuật; API Reference sinh từ file OpenAPI.",
    href: "/docs/manage",
    icon: BookOpen,
    accent: "bg-blue-500/10 text-blue-600 dark:text-blue-300",
    roles: [
      { value: "ADMIN", label: "Quản trị", description: "Toàn quyền: dự án, danh mục, API, phản hồi, nhật ký" },
      { value: "EDITOR", label: "Biên tập", description: "Viết, import OpenAPI, xuất bản tài liệu đã được duyệt" },
      { value: "REVIEWER", label: "Người duyệt", description: "Đọc và duyệt/yêu cầu sửa tài liệu" },
    ],
    settings: [
      { key: "TRYIT_ALLOWED_HOSTS", label: "Try-it allowed hosts", description: "Danh sách host được phép gọi thử API; để trống ở production", placeholder: "api.internal.local,localhost", type: "text" },
      { key: "OPENAPI_MAX_MB", label: "Dung lượng import tối đa (MB)", description: "Giới hạn file OpenAPI upload", placeholder: "20", type: "text" },
      { key: "OPENAPI_MAX_ENDPOINTS", label: "Số endpoint tối đa", description: "Giới hạn số endpoint import mỗi file", placeholder: "5000", type: "text" },
    ],
  },
  {
    key: "tasks",
    category: "tool",
    name: "Công việc",
    description: "Quản lý công việc theo Kanban, danh sách, dòng thời gian; dự án, lịch hạn chót và thống kê.",
    href: "/tasks",
    icon: SquareKanban,
    accent: "bg-violet-500/10 text-violet-600 dark:text-violet-300",
    roles: [
      { value: "ADMIN", label: "Quản trị", description: "Sửa, xóa mọi công việc và dự án" },
      { value: "MANAGER", label: "Quản lý", description: "Sửa mọi công việc, duyệt thành viên; không xóa việc của người khác" },
      { value: "MEMBER", label: "Thành viên", description: "Tạo việc; sửa việc mình tạo hoặc đã được duyệt tham gia" },
    ],
    settings: [
      { key: "TASKS_DEFAULT_VIEW", label: "Giao diện mặc định", description: "board | list | calendar", placeholder: "board", type: "text" },
      { key: "TASKS_MAX_PROJECTS_PER_USER", label: "Giới hạn dự án / user", description: "Số dự án tối đa mà mỗi người dùng có thể sở hữu", placeholder: "10", type: "text" },
    ],
  },
  {
    key: "voice",
    category: "tool",
    name: "Giọng nói",
    description: "Đọc văn bản tiếng Việt thành giọng nói và chuyển ghi âm thành văn bản, xử lý ngay trên trình duyệt.",
    href: "/voice",
    icon: AudioLines,
    accent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
    roles: [{ value: "USER", label: "Người dùng", description: "Dùng đầy đủ chức năng đọc và nhận dạng giọng nói" }],
    settings: [
      { key: "VOICE_PROVIDER", label: "Provider giọng nói", description: "Ví dụ: openai", placeholder: "openai", type: "text" },
      { key: "VOICE_API_KEY", label: "API key giọng nói", description: "Key dành cho provider giọng nói", placeholder: "sk-...", type: "password", secret: true },
      { key: "VOICE_API_URL", label: "API URL giọng nói", description: "Base URL provider tương thích OpenAI", placeholder: "https://api.openai.com/v1", type: "url" },
      { key: "VOICE_DEFAULT_LANGUAGE", label: "Ngôn ngữ mặc định", description: "vi-VN / en-US", placeholder: "vi-VN", type: "text" },
    ],
  },
  {
    key: "project-analyzer",
    category: "tool",
    name: "Phân tích dự án",
    description: "Phân tích cấu trúc, framework, API, database và dependency của source code Git hoặc ZIP upload.",
    href: "/project-analyzer",
    icon: BarChart3,
    accent: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-300",
    roles: [{ value: "USER", label: "Người dùng", description: "Chạy phân tích nguồn, kiểm tra framework, API và sơ đồ dữ liệu" }],
    settings: [
      { key: "PROJECT_ANALYZER_MAX_UPLOAD_MB", label: "Dung lượng upload tối đa", description: "Giới hạn file ZIP hoặc source archive", placeholder: "50", type: "text" },
      { key: "PROJECT_ANALYZER_ALLOW_GIT_URL", label: "Cho phép Git URL", description: "true / false", placeholder: "true", type: "text" },
    ],
  },
  {
    key: "image-studio",
    category: "tool",
    name: "Xử lý ảnh",
    description: "Chuyển đổi, nén, chỉnh sửa và tối ưu hình ảnh trực tiếp trên trình duyệt.",
    href: "/image-studio",
    icon: ImageIcon,
    accent: "bg-pink-500/10 text-pink-600 dark:text-pink-300",
    roles: [{ value: "USER", label: "Người dùng", description: "Xử lý hàng loạt hình ảnh: chuyển đổi, resize, nén và chỉnh sửa cơ bản" }],
    settings: [
      { key: "IMAGE_STUDIO_MAX_FILE_MB", label: "Dung lượng file tối đa", description: "Giới hạn ảnh upload 1 file", placeholder: "20", type: "text" },
      { key: "IMAGE_STUDIO_DEFAULT_FORMAT", label: "Định dạng mặc định", description: "png / jpeg / webp", placeholder: "webp", type: "text" },
    ],
  },
  {
    key: "pdf-to-word",
    category: "tool",
    name: "Chuyển PDF sang Word",
    description: "Chuyển đổi PDF thành DOCX chỉnh sửa được, giữ bố cục, hỗ trợ OCR và xử lý hàng loạt trên trình duyệt.",
    href: "/pdf-to-word",
    icon: FileText,
    accent: "bg-amber-500/10 text-amber-600 dark:text-amber-300",
    roles: [{ value: "USER", label: "Người dùng", description: "Tải lên PDF, phân tích chất lượng file, chọn chế độ chuyển đổi và xuất DOCX" }],
    settings: [
      { key: "PDF_TO_WORD_MAX_FILE_MB", label: "Dung lượng file tối đa", description: "Giới hạn PDF upload", placeholder: "25", type: "text" },
      { key: "PDF_TO_WORD_ENABLE_OCR", label: "Bật OCR", description: "true / false", placeholder: "true", type: "text" },
    ],
  },
  {
    key: "doc-compare",
    category: "tool",
    name: "So sánh tài liệu",
    description: "So sánh 2 phiên bản hợp đồng / tài liệu (DOCX, PDF, bản scan): tô đúng từng chữ bị thêm, xoá, sửa; xuất DOCX Track Changes.",
    href: "/doc-compare",
    icon: GitCompareArrows,
    accent: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-300",
    roles: [{ value: "USER", label: "Người dùng", description: "So sánh tài liệu, duyệt thay đổi, xuất báo cáo" }],
    settings: [
      { key: "DOC_COMPARE_MAX_FILE_MB", label: "Dung lượng file tối đa", description: "Giới hạn tổng tài liệu upload", placeholder: "20", type: "text" },
      { key: "DOC_COMPARE_MAX_PAGES", label: "Số trang tối đa / file", description: "Giới hạn cho xử lý so sánh", placeholder: "200", type: "text" },
    ],
  },
  {
    key: "translate-studio",
    category: "tool",
    name: "365 Translate Studio",
    description: "Quét chữ, nhận dạng giọng nói, chuyển âm thanh thành văn bản, dịch Anh – Việt và đọc to. Miễn phí, chạy ngay trên trình duyệt.",
    href: "/translate-studio",
    icon: Languages,
    accent: "bg-teal-500/10 text-teal-600 dark:text-teal-300",
    roles: [{ value: "USER", label: "Người dùng", description: "Sử dụng OCR, speech-to-text, dịch thuật và TTS trong một công cụ" }],
    // Không có cài đặt: mọi chức năng chạy miễn phí trên trình duyệt, không cần API key.
    settings: [],
  },
  {
    key: "speed-typing",
    category: "game",
    name: "Luyện gõ phím",
    description: "Trò chơi luyện gõ phím: đo WPM, CPM, độ chính xác; 8 cấp độ tốc độ, tiếng Việt / English / Code.",
    href: "/speed-typing",
    icon: Keyboard,
    accent: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-300",
    roles: [{ value: "USER", label: "Người chơi", description: "Luyện gõ, lưu kỷ lục và lịch sử của mình" }],
    settings: [
      { key: "SPEED_TYPING_MAX_HISTORY", label: "Số bản ghi lịch sử tối đa", description: "Số record lưu trên hồ sơ người chơi", placeholder: "100", type: "text" },
      { key: "SPEED_TYPING_DEFAULT_MODE", label: "Chế độ mặc định", description: "english / vietnamese / code", placeholder: "english", type: "text" },
    ],
  },
  {
    key: "listen-fill",
    category: "game",
    name: "Nghe & điền từ",
    description: "Luyện nghe ngoại ngữ: nghe câu và điền từ còn thiếu, gõ lại cả câu, chép chính tả. English, 日本語, 中文…",
    href: "/listen-fill",
    icon: Headphones,
    accent: "bg-violet-500/10 text-violet-600 dark:text-violet-300",
    roles: [
      { value: "EDITOR", label: "Biên tập nội dung", description: "Chơi và quản lý bài nghe trong Content Studio (soạn bài, import/export JSON & MP3)" },
      { value: "PLAYER", label: "Người chơi", description: "Luyện nghe, lưu XP và tiến độ của mình" },
    ],
    settings: [
      { key: "LISTEN_FILL_MAX_AUDIO_MB", label: "Dung lượng audio tối đa", description: "Giới hạn file MP3 upload", placeholder: "12", type: "text" },
      { key: "LISTEN_FILL_DEFAULT_LANG", label: "Ngôn ngữ mặc định", description: "en-US / ja-JP / zh-CN", placeholder: "en-US", type: "text" },
    ],
  },
] as const satisfies readonly ToolDefinition[];

export type ToolKey = (typeof TOOLS)[number]["key"];
export type ToolRoleOf<K extends ToolKey> = Extract<(typeof TOOLS)[number], { key: K }>["roles"][number]["value"];

export const TOOL_KEYS = TOOLS.map((t) => t.key) as ToolKey[];

export function getTool(key: string): ToolDefinition | undefined {
  return TOOLS.find((t) => t.key === key);
}

export function isToolKey(key: string): key is ToolKey {
  return TOOL_KEYS.includes(key as ToolKey);
}

export function isValidToolRole(tool: string, role: string): boolean {
  return !!getTool(tool)?.roles.some((r) => r.value === role);
}

/** Vai trò cao nhất của tool (Super Admin có vai trò này ở mọi tool) */
export function topRole(tool: ToolKey): string {
  return getTool(tool)!.roles[0].value;
}

export function roleLabel(tool: string, role: string | null | undefined): string {
  if (!role) return "Không có quyền";
  return getTool(tool)?.roles.find((r) => r.value === role)?.label ?? role;
}

export function getToolSettings(tool: string): readonly ToolSettingField[] {
  return getTool(tool)?.settings ?? [];
}
