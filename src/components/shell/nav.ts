import { Ticket, PlugZap, Siren, MapPinned, Car, GalleryVerticalEnd, CalendarCheck, Globe, Baby, BedDouble, CalendarHeart, Flame, Fuel, Moon, PaintRoller, Scale, SpellCheck, CreditCard, Timer, Mail, Banknote, Cake, Calculator as CalculatorIcon, Coins, GraduationCap, HeartPulse, Landmark, Percent, PiggyBank, Ruler, Smile, Zap, Gamepad2, HeartHandshake, Palette, ScanQrCode, IdCard, Disc3, Binary, Box, Braces, Code2, Database, FileCode2, KeyRound, Network, Regex, ShieldCheck, Terminal, AlertOctagon, Boxes, Type, Brush, Eraser, Images, Layers, Sparkles, Wand, ZoomIn, Anchor, AudioLines, BarChart3, Briefcase, CalendarDays, ClipboardCheck, FileText, FileUp, FolderKanban, FolderTree, GitCompareArrows, Headphones, History, DatabaseBackup, Image as ImageIcon, Keyboard, Languages, LayoutDashboard, MessageSquare, Mic, Newspaper, Server, SquarePen, Swords, TrendingUp, Users, type LucideIcon, BookUser, StickyNote, ShoppingBasket, CheckCheck } from "lucide-react";
import type { ToolKey } from "@/core/tools/registry";
import { CALCULATORS } from "@/modules/calculators/catalog";

/**
 * Menu con của từng tool trong sidebar trái. File này dùng được cả ở client lẫn server (không import gì của server).
 * THÊM TOOL MỚI: thêm tool vào src/core/tools/registry.ts, rồi khai báo menu con của nó ở TOOL_NAV bên dưới.
 */
export type NavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** true: chỉ sáng khi đúng đường dẫn (không tính trang con) */
  exact?: boolean;
  /** Quyền cần có (chỉ dùng cho Tài liệu API, kiểm ở server rồi truyền xuống) */
  perm?: string;
  /** Chỉ hiện với các vai trò này trong tool (vd. Content Studio chỉ cho người biên tập) */
  roles?: readonly string[];
};

export const TOOL_NAV: Record<ToolKey, readonly NavLink[]> = {
  "do-dung": [{ href: "/do-dung", label: "Xe & đồ dùng", icon: Car, exact: true }],
  "so-dia-chi": [{ href: "/so-dia-chi", label: "Sổ địa chỉ", icon: BookUser, exact: true }],
  "ghi-chu": [{ href: "/ghi-chu", label: "Ghi chú nhanh", icon: StickyNote, exact: true }],
  "di-cho": [{ href: "/di-cho", label: "Đi chợ & ăn gì", icon: ShoppingBasket, exact: true }],
  "thoi-quen": [{ href: "/thoi-quen", label: "Thói quen", icon: CheckCheck, exact: true }],
  flashcards: [{ href: "/flashcards", label: "Thẻ ghi nhớ", icon: GalleryVerticalEnd, exact: true }],
  voice: [
    { href: "/voice", label: "Đọc văn bản", icon: AudioLines, exact: true },
    { href: "/voice/stt", label: "Nhận dạng giọng nói", icon: Mic },
  ],
  tasks: [
    { href: "/tasks", label: "Tổng quan", icon: LayoutDashboard, exact: true },
    { href: "/tasks/board", label: "Công việc", icon: FolderKanban },
    { href: "/tasks/projects", label: "Dự án", icon: Briefcase },
    { href: "/tasks/calendar", label: "Lịch", icon: CalendarDays },
    { href: "/tasks/analytics", label: "Thống kê", icon: TrendingUp },
    { href: "/tasks/team", label: "Thành viên", icon: Users },
    { href: "/tasks/history", label: "Lịch sử", icon: History },
  ],
  news: [
    { href: "/news", label: "Bản tin hôm nay", icon: Newspaper, exact: true },
  ],
  docs: [
    { href: "/docs/manage", label: "Tổng quan", icon: LayoutDashboard, exact: true, perm: "content:read" },
    { href: "/docs/manage/documents", label: "Tài liệu", icon: FileText, perm: "content:read" },
    { href: "/docs/manage/reviews", label: "Hàng chờ review", icon: ClipboardCheck, perm: "content:read" },
    { href: "/docs/manage/structure", label: "Dự án, danh mục & menu", icon: FolderTree, perm: "content:read" },
    { href: "/docs/manage/api", label: "API Reference", icon: Server, perm: "content:read" },
    { href: "/docs/manage/import-guide", label: "Hướng dẫn import API", icon: FileUp, perm: "content:read" },
    { href: "/docs/manage/errors", label: "Error catalog", icon: AlertOctagon, perm: "content:read" },
    { href: "/docs/manage/media", label: "Hình ảnh", icon: ImageIcon, perm: "content:write" },
    { href: "/docs/manage/feedback", label: "Phản hồi", icon: MessageSquare, perm: "feedback:read" },
    { href: "/docs/manage/audit", label: "Nhật ký hoạt động", icon: History, perm: "audit:read" },
  ],
  "project-analyzer": [
    { href: "/project-analyzer", label: "Phân tích", icon: BarChart3, exact: true },
    { href: "/project-analyzer/report", label: "Báo cáo", icon: FileText },
  ],
  "image-studio": [
    { href: "/image-studio", label: "Chỉnh sửa ảnh", icon: ImageIcon, exact: true },
  ],
  "pdf-to-word": [
    { href: "/pdf-to-word", label: "Tạo DOCX", icon: FileText, exact: true },
  ],
  "doc-compare": [
    { href: "/doc-compare", label: "So sánh 2 phiên bản", icon: GitCompareArrows, exact: true },
  ],
  "translate-studio": [
    { href: "/translate-studio", label: "Tổng quan", icon: Languages, exact: true },
  ],
  "ai-image-studio": [
    { href: "/ai-image-studio", label: "Tổng quan", icon: LayoutDashboard, exact: true },
    { href: "/ai-image-studio/generate", label: "Tạo ảnh", icon: Sparkles },
    { href: "/ai-image-studio/edit", label: "Sửa ảnh", icon: Brush },
    { href: "/ai-image-studio/variations", label: "Biến thể", icon: Layers },
    { href: "/ai-image-studio/background", label: "Xoá nền", icon: Eraser },
    { href: "/ai-image-studio/upscale", label: "Phóng to", icon: ZoomIn },
    { href: "/ai-image-studio/text", label: "Sửa chữ trên ảnh", icon: Type },
    { href: "/ai-image-studio/prompt-builder", label: "Prompt Builder", icon: Wand },
    { href: "/ai-image-studio/gallery", label: "Thư viện ảnh", icon: Images },
    { href: "/ai-image-studio/models", label: "Mô hình & dịch vụ", icon: Boxes },
  ],
  "speed-typing": [
    { href: "/speed-typing", label: "Chơi ngay", icon: Keyboard, exact: true },
  ],
  "rolling-block": [{ href: "/rolling-block", label: "Chơi ngay", icon: Box, exact: true }],
  calendar: [{ href: "/calendar", label: "Lịch", icon: CalendarDays, exact: true }],
  reminders: [{ href: "/reminders", label: "Lời nhắc", icon: CalendarDays, exact: true }],
  expense: [{ href: "/expense", label: "Thu chi", icon: TrendingUp, exact: true }],
  "qr-pay": [{ href: "/qr-pay", label: "Tạo mã QR", icon: KeyRound, exact: true }],
  "split-bill": [{ href: "/split-bill", label: "Chia tiền", icon: Users, exact: true }],
  "color-picker": [{ href: "/color-picker", label: "Chọn màu", icon: Palette, exact: true }],
  "qr-maker": [{ href: "/qr-maker", label: "Tạo QR", icon: ScanQrCode, exact: true }],
  "id-photo": [{ href: "/id-photo", label: "Làm ảnh thẻ", icon: IdCard, exact: true }],
  "lucky-wheel": [{ href: "/lucky-wheel", label: "Vòng quay", icon: Disc3, exact: true }],
  "scan-pdf": [{ href: "/scan-pdf", label: "Tạo PDF", icon: FileUp, exact: true }],
  "unblock-puzzle": [{ href: "/unblock-puzzle", label: "Chơi ngay", icon: Boxes, exact: true }],
  "listen-fill": [
    { href: "/listen-fill", label: "Thư viện bài nghe", icon: Headphones, exact: true },
    { href: "/listen-fill/studio", label: "Quản lý nội dung", icon: SquarePen, roles: ["EDITOR"] },
  ],
  "word-quest": [{ href: "/word-quest", label: "Chơi ngay", icon: Swords, exact: true }],
  battleship: [{ href: "/battleship", label: "Chơi ngay", icon: Anchor, exact: true }],
  chess: [{ href: "/chess", label: "Chơi ngay", icon: Swords, exact: true }],
  xiangqi: [{ href: "/xiangqi", label: "Chơi ngay", icon: Swords, exact: true }],
  "dev-studio": [
    { href: "/dev-studio", label: "Format & Chuyển đổi", icon: Braces, exact: true },
    { href: "/dev-studio/jwt", label: "JWT Inspector", icon: KeyRound },
    { href: "/dev-studio/regex", label: "Regex Tester", icon: Regex },
    { href: "/dev-studio/encoder", label: "Base64 & URL", icon: Binary },
    { href: "/dev-studio/crypto", label: "Hash & Crypto", icon: ShieldCheck },
  ],
  "db-studio": [
    { href: "/db-studio", label: "Sơ đồ ERD", icon: Network, exact: true },
    { href: "/db-studio/converter", label: "Chuyển đổi Schema", icon: FileCode2 },
    { href: "/db-studio/mock-data", label: "Sinh dữ liệu mẫu", icon: Database },
    { href: "/db-studio/sql", label: "SQL Formatter", icon: Terminal },
  ],
};

/** Thứ tự nhóm tool trong sidebar */
export const NAV_ORDER: readonly ToolKey[] = [
  "reminders",
  "expense",
  "qr-pay",
  "split-bill",
  "scan-pdf",
  "id-photo",
  "qr-maker",
  "color-picker",
  "lucky-wheel",
  "do-dung",
  "flashcards",
  "so-dia-chi",
  "ghi-chu",
  "di-cho",
  "thoi-quen",
  "voice",
  "tasks",
  "news",
  "project-analyzer",
  "dev-studio",
  "db-studio",
  "image-studio",
  "pdf-to-word",
  "doc-compare",
  "translate-studio",
  "ai-image-studio",
  "docs",
  "calendar",
  "unblock-puzzle",
  "rolling-block",
  "speed-typing",
  "listen-fill",
  "word-quest",
  "battleship",
  "chess",
  "xiangqi",
];

/** Khu quản trị chia nhóm: mỗi nhóm là một mục riêng trong sidebar. */
export const ADMIN_NAV_GROUPS: readonly { key: string; name: string; links: readonly NavLink[] }[] = [
  {
    key: "business",
    name: "Người dùng & ủng hộ",
    links: [
      { href: "/admin", label: "Tổng quan", icon: LayoutDashboard, exact: true },
      { href: "/admin/customers", label: "Người đăng ký", icon: Briefcase },
      { href: "/admin/payment", label: "Ủng hộ & đăng ký", icon: KeyRound },
    ],
  },
  {
    key: "content",
    name: "Nội dung & tự động",
    links: [
      { href: "/admin/posts", label: "Bài viết", icon: Newspaper },
      { href: "/admin/letters", label: "Thư mỗi ngày", icon: Mail },
      { href: "/admin/automation", label: "Tự động hóa (n8n)", icon: Network },
    ],
  },
  { key: "tool-settings", name: "Cấu hình tool", links: [{ href: "/admin/tool-settings", label: "Cài đặt theo tool", icon: Server }] },
  {
    key: "system",
    name: "Hệ thống",
    links: [
      { href: "/admin/users", label: "Tài khoản nội bộ", icon: Users },
      { href: "/admin/audit", label: "Nhật ký hoạt động", icon: History },
      { href: "/admin/backup", label: "Sao lưu", icon: DatabaseBackup },
    ],
  },
];

/** Menu thêm của người dùng đăng ký: chủ đội quản lý thành viên. */
export const customerNav = (isOwner: boolean): NavLink[] => (isOwner ? [{ href: "/team", label: "Thành viên", icon: Users }] : []);

export function isActive(pathname: string, link: Pick<NavLink, "href" | "exact">) {
  return link.exact ? pathname === link.href : pathname === link.href || pathname.startsWith(`${link.href}/`);
}

/**
 * Mega menu: mỗi nhóm là một mục ở sidebar, bấm vào mở bảng liệt kê các tool của nhóm.
 * THÊM TOOL MỚI: ngoài registry.ts, xếp tool vào một nhóm ở đây (có test kiểm tra không tool nào bị bỏ sót;
 * tool chưa xếp nhóm vẫn hiện ở nhóm "Khác" để không bao giờ biến mất khỏi menu).
 */
export type MegaGroupDef = { id: string; label: string; hint: string; icon: LucideIcon; accent: string; tools: readonly ToolKey[] };

export const MEGA_GROUPS: readonly MegaGroupDef[] = [
  { id: "life", label: "Đời sống & tiền bạc", hint: "Nhắc việc, thu chi, QR, chia tiền", icon: HeartHandshake, accent: "bg-rose-500/10 text-rose-600 dark:text-rose-300", tools: ["ghi-chu", "so-dia-chi", "di-cho", "thoi-quen", "reminders", "expense", "qr-pay", "split-bill", "do-dung", "lucky-wheel", "calendar", "news"] },
  { id: "office", label: "Văn phòng & tài liệu", hint: "Công việc, PDF, dịch, giọng nói", icon: Briefcase, accent: "bg-violet-500/10 text-violet-600 dark:text-violet-300", tools: ["tasks", "docs", "scan-pdf", "pdf-to-word", "doc-compare", "translate-studio", "voice"] },
  { id: "media", label: "Ảnh & thiết kế", hint: "Ảnh thẻ, xử lý ảnh, AI, màu, QR", icon: Images, accent: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-300", tools: ["id-photo", "image-studio", "ai-image-studio", "color-picker", "qr-maker"] },
  { id: "dev", label: "Lập trình", hint: "Dev Toolbox, database, phân tích dự án", icon: Code2, accent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300", tools: ["dev-studio", "db-studio", "project-analyzer"] },
  { id: "play", label: "Trò chơi & học tập", hint: "Luyện gõ, nghe điền từ, cờ, giải đố", icon: Gamepad2, accent: "bg-amber-500/10 text-amber-600 dark:text-amber-300", tools: ["flashcards", "speed-typing", "listen-fill", "word-quest", "unblock-puzzle", "rolling-block", "battleship", "chess", "xiangqi"] },
];

/** Nhóm của một tool; chưa xếp thì null (menu đưa vào nhóm "Khác"). */
export const megaGroupOf = (key: ToolKey): MegaGroupDef | null => MEGA_GROUPS.find((g) => g.tools.includes(key)) ?? null;

const UTILITY_ICON: Record<string, LucideIcon> = {
  "/tinh/luong": Banknote,
  "/tinh/lai-vay": Landmark,
  "/tinh/tien-dien": Zap,
  "/tinh/lai-kep": PiggyBank,
  "/tinh/phan-tram": Percent,
  "/tinh/ty-gia": Coins,
  "/tinh/bmi": HeartPulse,
  "/tinh/tuoi": Cake,
  "/tinh/doi-don-vi": Ruler,
  "/tinh/gpa": GraduationCap,
  "/tinh/emoji": Smile,
  "/tinh/may-tinh": CalculatorIcon,
  "/tinh/doc-so": SpellCheck,
  "/tinh/tra-gop": CreditCard,
  "/tinh/so-gia": Scale,
  "/tinh/tien-xang": Fuel,
  "/tinh/vat-lieu": PaintRoller,
  "/tinh/lich-am": Moon,
  "/tinh/dem-gio": Timer,
  "/tinh/calo": Flame,
  "/tinh/du-sinh": Baby,
  "/tinh/chu-ky": CalendarHeart,
  "/tinh/giac-ngu": BedDouble,
  "/tinh/ngay-cong": CalendarCheck,
  "/tinh/mui-gio": Globe,
  "/tinh/xo-so": Ticket,
  "/tinh/gia-hom-nay": TrendingUp,
  "/tinh/lich-cat-dien": PlugZap,
  "/tinh/phat-giao-thong": Siren,
  "/tinh/sap-nhap": MapPinned,
};
const UTILITY_ACCENT: Record<string, string> = {
  "Tiền bạc": "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
  "Đời sống": "bg-rose-500/10 text-rose-600 dark:text-rose-300",
  "Sức khỏe": "bg-pink-500/10 text-pink-600 dark:text-pink-300",
  "Tra cứu": "bg-amber-500/10 text-amber-600 dark:text-amber-300",
  "Công việc & học tập": "bg-sky-500/10 text-sky-600 dark:text-sky-300",
};

/** Tiện ích tính toán công khai ở /tinh: là một nhóm trong mega menu. Tiện ích mới thêm vào catalog.ts tự có mặt ở đây. */
export const UTILITY_NAV = CALCULATORS.map((c) => ({ href: c.href, label: c.title, description: c.description, group: c.group, icon: UTILITY_ICON[c.href] ?? CalculatorIcon, accent: UTILITY_ACCENT[c.group] ?? UTILITY_ACCENT["Tiền bạc"] }));
