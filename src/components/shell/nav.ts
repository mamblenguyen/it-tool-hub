import { AlertOctagon, Anchor, AudioLines, BarChart3, Briefcase, CalendarDays, ClipboardCheck, FileText, FileUp, FolderKanban, FolderTree, GitCompareArrows, Headphones, History, Image as ImageIcon, Keyboard, Languages, LayoutDashboard, MessageSquare, Mic, Server, SquarePen, Swords, TrendingUp, Users, type LucideIcon } from "lucide-react";
import type { ToolKey } from "@/core/tools/registry";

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
  "speed-typing": [
    { href: "/speed-typing", label: "Chơi ngay", icon: Keyboard, exact: true },
  ],
  "listen-fill": [
    { href: "/listen-fill", label: "Thư viện bài nghe", icon: Headphones, exact: true },
    { href: "/listen-fill/studio", label: "Quản lý nội dung", icon: SquarePen, roles: ["EDITOR"] },
  ],
  "word-quest": [{ href: "/word-quest", label: "Chơi ngay", icon: Swords, exact: true }],
  battleship: [{ href: "/battleship", label: "Chơi ngay", icon: Anchor, exact: true }],
  chess: [{ href: "/chess", label: "Chơi ngay", icon: Swords, exact: true }],
  xiangqi: [{ href: "/xiangqi", label: "Chơi ngay", icon: Swords, exact: true }],
};

/** Thứ tự nhóm tool trong sidebar */
export const NAV_ORDER: readonly ToolKey[] = ["voice", "tasks", "project-analyzer", "image-studio", "pdf-to-word", "doc-compare", "translate-studio", "docs", "speed-typing", "listen-fill", "word-quest", "battleship", "chess", "xiangqi"];

export const ADMIN_NAV: readonly NavLink[] = [
  { href: "/admin/users", label: "Người dùng & phân quyền", icon: Users },
  { href: "/admin/tool-settings", label: "Cài đặt theo tool", icon: Server },
  { href: "/admin/audit", label: "Nhật ký hoạt động", icon: History },
];

export function isActive(pathname: string, link: Pick<NavLink, "href" | "exact">) {
  return link.exact ? pathname === link.href : pathname === link.href || pathname.startsWith(`${link.href}/`);
}
