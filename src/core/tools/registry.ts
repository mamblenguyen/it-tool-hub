import { Anchor, AudioLines, BarChart3, BookOpen, FileText, GitCompareArrows, Headphones, ImageIcon, Keyboard, Languages, SquareKanban, Swords, type LucideIcon } from "lucide-react";

/**
 * Danh sách tool của Hub. THÊM TOOL MỚI = thêm một mục ở đây (+ thư mục src/modules/<key>, route src/app/(hub)/<key>
 * và menu con trong src/components/shell/nav.ts).
 *
 * - `roles` xếp từ cao xuống thấp; vai trò đầu tiên là vai trò Super Admin nhận được trong tool.
 * - Quyền của người dùng trong tool lưu ở bảng ToolAccess (tool = key, role = value), không cần sửa database.
 */
export type ToolRole = { value: string; label: string; description: string };

export type ToolSettingOption = { value: string; label: string };

/**
 * Một cài đặt của tool (Super Admin sửa ở /admin/tool-settings).
 * Giá trị dùng theo thứ tự: database → biến môi trường cùng tên → `default`. Giá trị sai kiểu / ngoài khoảng bị bỏ qua.
 * Đọc ở server bằng getToolConfig() (src/core/tool-settings.ts) rồi truyền xuống giao diện của tool.
 */
export type ToolSettingField = {
  key: string;
  label: string;
  description?: string;
  /** text: chuỗi tự do · int: số nguyên trong [min, max] · bool: bật/tắt · enum: một trong `options` */
  kind: "text" | "int" | "bool" | "enum";
  default: string;
  min?: number;
  max?: number;
  /** Giới hạn trên khi chạy trên Vercel (request tối đa ~4.5MB), thay cho `max` */
  vercelMax?: number;
  options?: readonly ToolSettingOption[];
  placeholder?: string;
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
  /** Ảnh bìa hiển thị trên thẻ ở trang chủ (đường dẫn trong public/) */
  thumbnail?: string;
  /** Nhãn trạng thái ngắn trên thẻ (vd. "Mới", "Beta") */
  badge?: string;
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
    thumbnail: "/thumbnails/docs.svg",
    roles: [
      { value: "ADMIN", label: "Quản trị", description: "Toàn quyền: dự án, danh mục, API, phản hồi, nhật ký" },
      { value: "EDITOR", label: "Biên tập", description: "Viết, import OpenAPI, xuất bản tài liệu đã được duyệt" },
      { value: "REVIEWER", label: "Người duyệt", description: "Đọc và duyệt/yêu cầu sửa tài liệu" },
    ],
    settings: [
      { key: "TRYIT_ALLOWED_HOSTS", kind: "text", default: "", label: "Host nội bộ được phép gọi thử (Try it)", description: "Mặc định Try it chặn mọi địa chỉ IP nội bộ. Liệt kê host (cách nhau bởi dấu phẩy) được ngoại lệ; để trống ở production.", placeholder: "api.internal.local,localhost" },
      { key: "OPENAPI_MAX_MB", kind: "int", default: "20", min: 1, max: 100, label: "Dung lượng file OpenAPI tối đa (MB)", description: "Tính sau khi giải nén. File được nén trên trình duyệt trước khi gửi nên vẫn vượt được giới hạn 4.5MB của Vercel." },
      { key: "OPENAPI_MAX_ENDPOINTS", kind: "int", default: "5000", min: 100, max: 20000, label: "Số endpoint tối đa mỗi file", description: "Import bị từ chối nếu file có nhiều endpoint hơn." },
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
    thumbnail: "/thumbnails/tasks.svg",
    roles: [
      { value: "ADMIN", label: "Quản trị", description: "Sửa, xóa mọi công việc và dự án" },
      { value: "MANAGER", label: "Quản lý", description: "Sửa mọi công việc, duyệt thành viên; không xóa việc của người khác" },
      { value: "MEMBER", label: "Thành viên", description: "Tạo việc; sửa việc mình tạo hoặc đã được duyệt tham gia" },
    ],
    settings: [
      { key: "TASKS_DEFAULT_VIEW", kind: "enum", default: "overview", label: "Trang mở ra khi vào Công việc", options: [{ value: "overview", label: "Tổng quan" }, { value: "board", label: "Bảng công việc" }, { value: "calendar", label: "Lịch" }, { value: "projects", label: "Dự án" }] },
      { key: "TASKS_MAX_PROJECTS_PER_USER", kind: "int", default: "0", min: 0, max: 1000, label: "Số dự án tối đa mỗi người được tạo", description: "0 = không giới hạn. Super Admin và vai trò Quản trị của Công việc không bị giới hạn." },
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
    thumbnail: "/thumbnails/voice.svg",
    roles: [{ value: "USER", label: "Người dùng", description: "Dùng đầy đủ chức năng đọc và nhận dạng giọng nói" }],
    settings: [
      { key: "VOICE_DEFAULT_LANGUAGE", kind: "enum", default: "vi-VN", label: "Ngôn ngữ nhận dạng mặc định", description: "Ngôn ngữ được chọn sẵn khi mở Nhận dạng giọng nói.", options: [{ value: "vi-VN", label: "Tiếng Việt" }, { value: "en-US", label: "Tiếng Anh" }] },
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
    thumbnail: "/thumbnails/project-analyzer.svg",
    roles: [{ value: "USER", label: "Người dùng", description: "Chạy phân tích nguồn, kiểm tra framework, API và sơ đồ dữ liệu" }],
    settings: [
      { key: "PROJECT_ANALYZER_MAX_UPLOAD_MB", kind: "int", default: "4", min: 1, max: 30, vercelMax: 4, label: "Dung lượng ZIP tối đa (MB)", description: "Trên Vercel tối đa 4MB (Vercel từ chối request lớn hơn ~4.5MB). Trên VPS tối đa 30MB." },
      { key: "PROJECT_ANALYZER_ALLOW_GIT_URL", kind: "bool", default: "true", label: "Cho phân tích từ GitHub URL", description: "Tắt để chỉ cho upload ZIP." },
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
    thumbnail: "/thumbnails/image-studio.svg",
    roles: [{ value: "USER", label: "Người dùng", description: "Xử lý hàng loạt hình ảnh: chuyển đổi, resize, nén và chỉnh sửa cơ bản" }],
    settings: [
      { key: "IMAGE_STUDIO_MAX_FILE_MB", kind: "int", default: "50", min: 1, max: 200, label: "Dung lượng tối đa mỗi ảnh (MB)", description: "Ảnh xử lý ngay trên trình duyệt; ảnh quá lớn có thể làm chậm máy yếu." },
      { key: "IMAGE_STUDIO_DEFAULT_FORMAT", kind: "enum", default: "jpeg", label: "Định dạng xuất mặc định", options: [{ value: "jpeg", label: "JPEG" }, { value: "webp", label: "WebP" }, { value: "png", label: "PNG" }] },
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
    thumbnail: "/thumbnails/pdf-to-word.svg",
    roles: [{ value: "USER", label: "Người dùng", description: "Tải lên PDF, phân tích chất lượng file, chọn chế độ chuyển đổi và xuất DOCX" }],
    settings: [
      { key: "PDF_TO_WORD_MAX_FILE_MB", kind: "int", default: "50", min: 1, max: 200, label: "Dung lượng PDF tối đa (MB)", description: "Chuyển đổi chạy trên trình duyệt; file quá lớn có thể làm treo tab ở máy yếu." },
      { key: "PDF_TO_WORD_ENABLE_OCR", kind: "bool", default: "true", label: "Cho phép OCR", description: "Tắt để ẩn chế độ \"OCR toàn bộ\" và bỏ nhận dạng trang scan (nhanh hơn, nhưng trang scan sẽ thành ảnh)." },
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
    thumbnail: "/thumbnails/doc-compare.svg",
    roles: [{ value: "USER", label: "Người dùng", description: "So sánh tài liệu, duyệt thay đổi, xuất báo cáo" }],
    settings: [
      { key: "DOC_COMPARE_MAX_FILE_MB", kind: "int", default: "60", min: 1, max: 200, label: "Dung lượng tối đa mỗi tài liệu (MB)" },
      { key: "DOC_COMPARE_MAX_PAGES", kind: "int", default: "300", min: 1, max: 2000, label: "Số trang PDF tối đa mỗi tài liệu", description: "Tài liệu dài hơn bị từ chối trước khi đọc (OCR trang scan tốn thời gian)." },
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
    thumbnail: "/thumbnails/translate-studio.svg",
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
    thumbnail: "/thumbnails/speed-typing.svg",
    roles: [{ value: "USER", label: "Người chơi", description: "Luyện gõ, lưu kỷ lục và lịch sử của mình" }],
    settings: [
      { key: "SPEED_TYPING_MAX_HISTORY", kind: "int", default: "100", min: 10, max: 500, label: "Số lượt chơi lưu trong lịch sử", description: "Lịch sử lưu theo tài khoản người chơi." },
      { key: "SPEED_TYPING_DEFAULT_MODE", kind: "enum", default: "vietnamese", label: "Ngôn ngữ luyện mặc định", options: [{ value: "vietnamese", label: "Tiếng Việt" }, { value: "english", label: "English" }, { value: "code", label: "Code" }] },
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
    thumbnail: "/thumbnails/listen-fill.svg",
    roles: [
      { value: "EDITOR", label: "Biên tập nội dung", description: "Chơi và quản lý bài nghe trong Content Studio (soạn bài, import/export JSON & MP3)" },
      { value: "PLAYER", label: "Người chơi", description: "Luyện nghe, lưu XP và tiến độ của mình" },
    ],
    settings: [
      { key: "LISTEN_FILL_MAX_AUDIO_MB", kind: "int", default: "4", min: 1, max: 30, vercelMax: 4, label: "Dung lượng MP3 tối đa mỗi bài (MB)", description: "Trên Vercel tối đa 4MB (~8 phút MP3 64kbps). Trên VPS tối đa 30MB." },
      { key: "LISTEN_FILL_DEFAULT_LANG", kind: "enum", default: "", label: "Ngôn ngữ lọc sẵn ở thư viện bài", options: [{ value: "", label: "Tất cả ngôn ngữ" }, { value: "en", label: "English" }, { value: "ja", label: "日本語" }, { value: "zh", label: "中文" }, { value: "ko", label: "한국어" }, { value: "fr", label: "Français" }, { value: "de", label: "Deutsch" }, { value: "es", label: "Español" }, { value: "vi", label: "Tiếng Việt" }] },
    ],
  },
  {
    key: "word-quest",
    category: "game",
    name: "365 Word Quest",
    description: "Phiêu lưu ghép chữ: ghép từ tiếng Anh để chiến đấu, 3 cuốn sách · 30 chương, vật phẩm, ngọc, boss, sổ từ vựng.",
    href: "/word-quest",
    icon: Swords,
    accent: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    thumbnail: "/games/word-quest/thumbnail.svg",
    badge: "Mới",
    roles: [{ value: "PLAYER", label: "Người chơi", description: "Chơi chiến dịch, mini games; tiến trình lưu trên trình duyệt theo tài khoản" }],
    settings: [],
  },
  {
    key: "battleship",
    category: "game",
    name: "Battleship Arena",
    description: "Đấu trường hải chiến chiến thuật: bố trí 5 chiến hạm trên lưới 10×10 và đối đầu AI ở 3 cấp độ.",
    href: "/battleship",
    icon: Anchor,
    accent: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
    thumbnail: "/games/battleship/thumbnail.svg",
    badge: "Mới",
    roles: [{ value: "PLAYER", label: "Người chơi", description: "Chơi Classic Battle với AI; lưu thiết lập và thành tích trên trình duyệt" }],
    settings: [],
  },
  {
    key: "chess", category: "game", name: "Cờ vua", href: "/chess", icon: Swords,
    description: "Cờ vua luật chuẩn: đấu AI 5 cấp độ, hai người cùng máy hoặc phòng realtime có đồng hồ.",
    accent: "bg-slate-500/10 text-slate-700 dark:text-slate-300", thumbnail: "/games/chess/thumbnail.svg", badge: "Mới",
    roles: [{ value: "PLAYER", label: "Người chơi", description: "Chơi với máy, tại chỗ và multiplayer realtime" }], settings: [],
  },
  {
    key: "xiangqi", category: "game", name: "Cờ tướng", href: "/xiangqi", icon: Swords,
    description: "Cờ tướng đầy đủ luật: đấu AI 5 cấp độ, hai người cùng máy hoặc phòng realtime có đồng hồ.",
    accent: "bg-red-500/10 text-red-700 dark:text-red-300", thumbnail: "/games/xiangqi/thumbnail.svg", badge: "Mới",
    roles: [{ value: "PLAYER", label: "Người chơi", description: "Chơi với máy, tại chỗ và multiplayer realtime" }], settings: [],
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
