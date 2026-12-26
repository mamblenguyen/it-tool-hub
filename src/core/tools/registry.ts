import { NEWS_ENABLED, ONLINE_GAMES_ENABLED } from "../features";
import { Anchor, AudioLines, BarChart3, BookOpen, Box, CalendarDays, Code2, Database, FileText, GitCompareArrows, Headphones, ImageIcon, Keyboard, Languages, Newspaper, SquareKanban, Swords, WandSparkles, type LucideIcon, BellRing, QrCode, ScanLine, Users, Wallet, Palette, ScanQrCode, IdCard, Disc3, Car, GalleryVerticalEnd, BookUser, StickyNote, ShoppingBasket, CheckCheck } from "lucide-react";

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
  /** Giá trị bí mật (API token…): không bao giờ hiện lại / gửi xuống trình duyệt; để trống khi lưu = giữ nguyên. Chỉ dùng ở server. */
  secret?: boolean;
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

const ALL_TOOLS = [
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
    key: "news",
    category: "tool",
    name: "Bản tin",
    description: "Tin nổi bật mỗi sáng theo chuyên ngành, tự tổng hợp từ các báo chính thống trong nước và quốc tế, kèm số báo cùng đưa tin và link bài gốc.",
    href: "/news",
    icon: Newspaper,
    accent: "bg-amber-500/10 text-amber-600 dark:text-amber-300",
    thumbnail: "/thumbnails/news.svg",
    badge: "Mới",
    roles: [
      { value: "ADMIN", label: "Quản lý", description: "Đọc bản tin, thêm/bớt chuyên ngành và nguồn tin, bấm cập nhật ngay" },
      { value: "READER", label: "Người đọc", description: "Đọc bản tin hằng ngày" },
    ],
    settings: [
      { key: "NEWS_ENABLED", kind: "bool", default: "true", label: "Tự động cập nhật bản tin mỗi sáng", description: "Tắt để hub không tự thu thập tin mỗi sáng. Nút \"Cập nhật ngay\" của Quản lý vẫn chạy được. Hub tự đọc RSS, không dùng Claude hay máy chủ riêng." },
      { key: "NEWS_ITEMS_PER_CATEGORY", kind: "int", default: "6", min: 3, max: 12, label: "Số tin nổi bật mỗi chuyên ngành", description: "Số tin quan trọng nhất (nhiều báo cùng đưa tin nhất) hiển thị ở mỗi chuyên ngành." },
      { key: "NEWS_MAX_AGE_HOURS", kind: "int", default: "30", min: 6, max: 72, label: "Chỉ lấy bài đăng trong vòng (giờ)", description: "Bài cũ hơn mốc này bị bỏ qua để bản tin luôn là tin mới." },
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
    key: "ai-image-studio",
    category: "tool",
    name: "AI Image Studio",
    description: "Tạo ảnh từ mô tả, sửa ảnh, tạo biến thể bằng FLUX (Cloudflare Workers AI, miễn phí theo hạn mức ngày); xoá nền, phóng to, sửa chữ trên ảnh ngay trên trình duyệt.",
    href: "/ai-image-studio",
    icon: WandSparkles,
    accent: "bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300",
    thumbnail: "/thumbnails/ai-image-studio.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Dùng mọi công cụ AI tạo / xử lý ảnh, thư viện ảnh và prompt riêng của mình" }],
    // Tạo / sửa ảnh: Cloudflare Workers AI (FLUX), gói Free 10 000 neurons/ngày — vượt hạn mức chỉ báo lỗi, không tự tính tiền.
    // Xoá nền / phóng to: chạy trên trình duyệt (miễn phí). Super Admin nhập tay các giá trị dưới đây; API token lưu dạng bí mật.
    settings: [
      { key: "AI_STUDIO_CF_ACCOUNT_ID", kind: "text", default: "", label: "Cloudflare Account ID", placeholder: "32 ký tự hex", description: "Cloudflare dashboard → Workers AI (hoặc Account home) → Account ID." },
      { key: "AI_STUDIO_CF_API_TOKEN", kind: "text", default: "", secret: true, label: "Cloudflare API token (Workers AI)", placeholder: "Dán token", description: "Tạo token với quyền Workers AI (Read + Edit). Chỉ lưu ở máy chủ, không bao giờ gửi xuống trình duyệt." },
      { key: "AI_STUDIO_GEMINI_ENABLED", kind: "bool", default: "true", label: "Cho phép dùng Google Gemini (trả phí, key riêng)", description: "Bật: người dùng có thể chọn mô hình Gemini và tự nhập API key của chính họ — Google tính phí vào tài khoản của key đó, Hub không trả. Tắt: chỉ còn FLUX miễn phí." },
      { key: "AI_STUDIO_CLOUD_MODEL", kind: "enum", default: "flux-2-klein-4b", label: "Mô hình tạo ảnh mặc định", options: [{ value: "flux-2-klein-4b", label: "FLUX.2 klein 4B — tạo + sửa ảnh, cân bằng (~90 ảnh/ngày)" }, { value: "flux-2-klein-9b", label: "FLUX.2 klein 9B — chính xác nhất, tốn hạn mức (~7 ảnh/ngày)" }, { value: "flux-1-schnell", label: "FLUX.1 schnell — nhiều ảnh nhất, chỉ tạo mới" }] },
      { key: "AI_STUDIO_DAILY_LIMIT", kind: "int", default: "20", min: 1, max: 500, label: "Số ảnh tối đa mỗi người mỗi ngày", description: "Hạn mức miễn phí 10 000 neurons/ngày của Cloudflare dùng chung cho cả Hub." },
      { key: "AI_STUDIO_BG_MODEL", kind: "enum", default: "u2net", label: "Mô hình xoá nền mặc định", options: [{ value: "u2net", label: "U²-Net (rembg) — ổn định trên mọi máy (176 MB)" }, { value: "modnet", label: "MODNet — nhẹ, chân dung (26 MB)" }] },
      { key: "AI_STUDIO_MODEL_HOST", kind: "text", default: "https://huggingface.co", label: "Địa chỉ tải mô hình xoá nền / phóng to", placeholder: "https://huggingface.co", description: "Mô hình xoá nền / phóng to chạy trên trình duyệt, tải miễn phí từ Hugging Face. Có thể trỏ tới bản sao nội bộ cùng cấu trúc <địa chỉ>/<repo>/resolve/main/<file>." },
      { key: "AI_STUDIO_DEFAULT_SIZE", kind: "enum", default: "1024x1024", label: "Kích thước ảnh mặc định", options: [{ value: "1024x1024", label: "1024 × 1024 (vuông)" }, { value: "768x1024", label: "768 × 1024 (dọc)" }, { value: "1024x768", label: "1024 × 768 (ngang)" }, { value: "512x512", label: "512 × 512 (tiết kiệm hạn mức)" }] },
      { key: "AI_STUDIO_MAX_INPUT_MB", kind: "int", default: "25", min: 1, max: 100, label: "Dung lượng ảnh tải lên tối đa (MB)" },
      { key: "AI_STUDIO_MAX_INPUT_MP", kind: "int", default: "16", min: 1, max: 50, label: "Độ phân giải ảnh tải lên tối đa (megapixel)", description: "Ảnh quá lớn làm treo máy yếu khi xoá nền / phóng to." },
      { key: "AI_STUDIO_MAX_OUTPUT_SIDE", kind: "int", default: "4096", min: 1024, max: 8192, label: "Cạnh dài tối đa của ảnh phóng to (px)" },
      { key: "AI_STUDIO_GALLERY_LIMIT", kind: "int", default: "300", min: 10, max: 2000, label: "Số ảnh tối đa trong thư viện mỗi người", description: "Thư viện lưu trên trình duyệt của từng người (không tốn dung lượng máy chủ)." },
    ],
  },
  {
    key: "calendar",
    category: "tool",
    name: "Lịch & Nhắc việc",
    description: "Lịch dương – âm Việt Nam, ghi chú theo ngày, nhắc giờ; có widget gắn ngay trên desktop (app Electron).",
    href: "/calendar",
    icon: CalendarDays,
    accent: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
    thumbnail: "/thumbnails/calendar.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Xem lịch âm dương, ghi chú và nhắc việc (lưu trên trình duyệt)" }],
    settings: [],
  },
  {
    key: "unblock-puzzle",
    category: "game",
    name: "Unblock Puzzle",
    description: "Trượt khối gỗ trên bàn 6×6, mở đường cho khối đỏ qua 100 màn được BFS xác minh.",
    href: "/unblock-puzzle",
    icon: Box,
    accent: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
    thumbnail: "/games/unblock-puzzle/thumbnail.svg",
    badge: "Mới",
    roles: [{ value: "PLAYER", label: "Người chơi", description: "Chơi Classic, Daily Challenge và lưu tiến trình trên trình duyệt" }],
    settings: [],
  },
  {
    key: "rolling-block",
    category: "game",
    name: "Rolling Block 3D",
    description: "Giải đố không gian premium: lăn khối qua 50 màn nổi, chinh phục cầu, công tắc và ô dễ vỡ.",
    href: "/rolling-block",
    icon: Box,
    accent: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-300",
    thumbnail: "/games/rolling-block/thumbnail.svg",
    badge: "Mới",
    roles: [{ value: "PLAYER", label: "Người chơi", description: "Chơi 50 màn và lưu tiến trình trên trình duyệt" }],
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
    roles: [{ value: "PLAYER", label: "Người chơi", description: "Chơi chiến dịch, mini games; tiến trình lưu theo tài khoản, chơi tiếp được trên mọi thiết bị" }],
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
    description: ONLINE_GAMES_ENABLED ? "Cờ vua luật chuẩn: đấu AI 5 cấp độ, hai người cùng máy hoặc phòng realtime có đồng hồ." : "Cờ vua luật chuẩn: đấu AI 5 cấp độ hoặc hai người cùng máy.",
    accent: "bg-slate-500/10 text-slate-700 dark:text-slate-300", thumbnail: "/games/chess/thumbnail.svg", badge: "Mới",
    roles: [{ value: "PLAYER", label: "Người chơi", description: ONLINE_GAMES_ENABLED ? "Chơi với máy, tại chỗ và multiplayer realtime" : "Chơi với máy và tại chỗ" }], settings: [],
  },
  {
    key: "xiangqi", category: "game", name: "Cờ tướng", href: "/xiangqi", icon: Swords,
    description: ONLINE_GAMES_ENABLED ? "Cờ tướng đầy đủ luật: đấu AI 5 cấp độ, hai người cùng máy hoặc phòng realtime có đồng hồ." : "Cờ tướng đầy đủ luật: đấu AI 5 cấp độ hoặc hai người cùng máy.",
    accent: "bg-red-500/10 text-red-700 dark:text-red-300", thumbnail: "/games/xiangqi/thumbnail.svg", badge: "Mới",
    roles: [{ value: "PLAYER", label: "Người chơi", description: ONLINE_GAMES_ENABLED ? "Chơi với máy, tại chỗ và multiplayer realtime" : "Chơi với máy và tại chỗ" }], settings: [],
  },
  {
    key: "dev-studio",
    category: "tool",
    name: "Dev Toolbox",
    description: "Format & validate JSON/YAML/SQL/XML, giải mã JWT, Regex tester, mã hoá Base64/URL và băm mật khẩu.",
    href: "/dev-studio",
    icon: Code2,
    accent: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-300",
    thumbnail: "/thumbnails/dev-studio.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Sử dụng đầy đủ các tiện ích chuyển đổi, giải mã và format dữ liệu" }],
    settings: [
      { key: "DEV_STUDIO_DEFAULT_INDENT", kind: "enum", default: "2", label: "Khoảng cách lùi dòng mặc định", options: [{ value: "2", label: "2 khoảng trắng" }, { value: "4", label: "4 khoảng trắng" }, { value: "tab", label: "Dấu Tab" }] },
    ],
  },
  {
    key: "db-studio",
    category: "tool",
    name: "Database & Schema",
    description: "Sơ đồ quan hệ ERD tương tác, chuyển đổi Schema (SQL ↔ Prisma ↔ TypeScript ↔ Zod), sinh dữ liệu giả lập.",
    href: "/db-studio",
    icon: Database,
    accent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
    thumbnail: "/thumbnails/db-studio.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Thiết kế sơ đồ ERD, chuyển đổi schema và sinh dữ liệu mẫu" }],
    settings: [
      { key: "DB_STUDIO_DEFAULT_DIALECT", kind: "enum", default: "postgres", label: "Hệ quản trị CSDL mặc định", options: [{ value: "postgres", label: "PostgreSQL" }, { value: "mysql", label: "MySQL" }, { value: "sqlite", label: "SQLite" }] },
    ],
  },
  {
    key: "reminders",
    category: "tool",
    name: "Nhắc việc",
    description: "Nhắc giỗ, sinh nhật theo âm lịch, hóa đơn, đáo hạn bằng thông báo trên điện thoại.",
    href: "/reminders",
    icon: BellRing,
    accent: "bg-rose-500/10 text-rose-600 dark:text-rose-300",
    thumbnail: "/thumbnails/reminders.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Xem và tạo lời nhắc của riêng mình" }],
    settings: [],
  },
  {
    key: "expense",
    category: "tool",
    name: "Sổ thu chi",
    description: "Ghi nhanh tiền thu, tiền chi; xem tiền đi đâu trong tháng; xuất Excel.",
    href: "/expense",
    icon: Wallet,
    accent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
    thumbnail: "/thumbnails/expense.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Ghi và xem thu chi của riêng mình" }],
    settings: [],
  },
  {
    key: "qr-pay",
    category: "tool",
    name: "Mã QR nhận tiền",
    description: "Tạo mã VietQR có sẵn số tiền và nội dung để khách quét chuyển khoản.",
    href: "/qr-pay",
    icon: QrCode,
    accent: "bg-blue-500/10 text-blue-600 dark:text-blue-300",
    thumbnail: "/thumbnails/qr-pay.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Tạo mã QR nhận tiền" }],
    settings: [],
  },
  {
    key: "split-bill",
    category: "tool",
    name: "Chia tiền nhóm",
    description: "Ghi ai trả gì khi đi ăn, đi chơi; tính ai chuyển cho ai bao nhiêu.",
    href: "/split-bill",
    icon: Users,
    accent: "bg-amber-500/10 text-amber-600 dark:text-amber-300",
    thumbnail: "/thumbnails/split-bill.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Chia tiền cho nhóm" }],
    settings: [],
  },
  {
    key: "color-picker",
    category: "tool",
    name: "Chọn màu (HEX, RGB, HSL)",
    description: "Chọn màu, đổi qua lại HEX, RGB, HSL, lấy màu trên màn hình, gợi ý phối màu và kiểm tra chữ có dễ đọc không.",
    href: "/color-picker",
    icon: Palette,
    accent: "bg-pink-500/10 text-pink-600 dark:text-pink-300",
    thumbnail: "/thumbnails/color-picker.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Dùng bộ chọn màu" }],
    settings: [],
  },
  {
    key: "qr-maker",
    category: "tool",
    name: "Tạo mã QR",
    description: "Tạo mã QR cho liên kết, văn bản, wifi, số điện thoại, email, danh bạ. Tải PNG hoặc SVG.",
    href: "/qr-maker",
    icon: ScanQrCode,
    accent: "bg-sky-500/10 text-sky-600 dark:text-sky-300",
    thumbnail: "/thumbnails/qr-maker.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Tạo mã QR" }],
    settings: [],
  },
  {
    key: "id-photo",
    category: "tool",
    name: "Ảnh thẻ",
    description: "Làm ảnh thẻ 3×4, 4×6 và các khổ khác: tự tách nền, đổi màu nền, xuất tờ in 10×15. Xử lý ngay trên máy, ảnh không tải lên.",
    href: "/id-photo",
    icon: IdCard,
    accent: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-300",
    thumbnail: "/thumbnails/id-photo.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Làm ảnh thẻ" }],
    settings: [],
  },
  {
    key: "lucky-wheel",
    category: "tool",
    name: "Vòng quay may mắn",
    description: "Bốc thăm, chọn người trúng thưởng, chọn món ăn, chia đội ngẫu nhiên bằng vòng quay.",
    href: "/lucky-wheel",
    icon: Disc3,
    accent: "bg-rose-500/10 text-rose-600 dark:text-rose-300",
    thumbnail: "/thumbnails/lucky-wheel.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Dùng vòng quay" }],
    settings: [],
  },
  {
    key: "scan-pdf",
    category: "tool",
    name: "Chụp giấy tờ thành PDF",
    description: "Chụp giấy tờ bằng điện thoại, làm rõ chữ và ghép thành một file PDF.",
    href: "/scan-pdf",
    icon: ScanLine,
    accent: "bg-violet-500/10 text-violet-600 dark:text-violet-300",
    thumbnail: "/thumbnails/scan-pdf.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Tạo PDF từ ảnh chụp" }],
    settings: [],
  },
  {
    key: "do-dung",
    category: "tool",
    name: "Xe & đồ dùng",
    description: "Nhớ hạn đăng kiểm, bảo hiểm xe; ghi sổ bảo dưỡng và bảo hành đồ dùng.",
    href: "/do-dung",
    icon: Car,
    accent: "bg-orange-500/10 text-orange-600 dark:text-orange-300",
    thumbnail: "/thumbnails/do-dung.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Quản lý sổ xe và đồ dùng của riêng mình" }],
    settings: [],
  },
  {
    key: "flashcards",
    category: "tool",
    name: "Thẻ ghi nhớ",
    description: "Tự tạo bộ thẻ từ vựng, kiến thức và ôn lại đúng lúc để nhớ lâu.",
    href: "/flashcards",
    icon: GalleryVerticalEnd,
    accent: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-300",
    thumbnail: "/thumbnails/flashcards.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Tạo và ôn thẻ của riêng mình" }],
    settings: [],
  },
  {
    key: "so-dia-chi",
    category: "tool",
    name: "Sổ địa chỉ",
    description: "Số khẩn cấp, điện nước, công an phường, thợ quen: bấm là gọi.",
    href: "/so-dia-chi",
    icon: BookUser,
    accent: "bg-sky-500/10 text-sky-600 dark:text-sky-300",
    thumbnail: "/thumbnails/so-dia-chi.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Lưu và gọi số trong sổ của mình" }],
    settings: [],
  },
  {
    key: "ghi-chu",
    category: "tool",
    name: "Ghi chú nhanh",
    description: "Ghi điều cần nhớ, đồng bộ giữa điện thoại và máy tính.",
    href: "/ghi-chu",
    icon: StickyNote,
    accent: "bg-yellow-500/10 text-yellow-600 dark:text-yellow-300",
    thumbnail: "/thumbnails/ghi-chu.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Ghi chú của riêng mình" }],
    settings: [],
  },
  {
    key: "di-cho",
    category: "tool",
    name: "Đi chợ & ăn gì",
    description: "Gợi ý món hôm nay và danh sách đi chợ.",
    href: "/di-cho",
    icon: ShoppingBasket,
    accent: "bg-green-500/10 text-green-600 dark:text-green-300",
    thumbnail: "/thumbnails/di-cho.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Danh sách đi chợ của riêng mình" }],
    settings: [],
  },
  {
    key: "thoi-quen",
    category: "tool",
    name: "Thói quen",
    description: "Theo dõi thói quen hằng ngày và chuỗi ngày liên tiếp.",
    href: "/thoi-quen",
    icon: CheckCheck,
    accent: "bg-pink-500/10 text-pink-600 dark:text-pink-300",
    thumbnail: "/thumbnails/thoi-quen.svg",
    badge: "Mới",
    roles: [{ value: "USER", label: "Người dùng", description: "Theo dõi thói quen của riêng mình" }],
    settings: [],
  },
] as const satisfies readonly ToolDefinition[];

/** Tool đang bật ở bản triển khai này: tool đã tắt không có trong menu, không cấp quyền được, không mở được. */
export const TOOLS: readonly (typeof ALL_TOOLS)[number][] = ALL_TOOLS.filter((t) => NEWS_ENABLED || t.key !== "news");

export type ToolKey = (typeof ALL_TOOLS)[number]["key"];
export type ToolRoleOf<K extends ToolKey> = Extract<(typeof ALL_TOOLS)[number], { key: K }>["roles"][number]["value"];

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
