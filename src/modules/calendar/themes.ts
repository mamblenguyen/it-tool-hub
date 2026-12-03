/**
 * Theme của Lịch: mỗi theme là một bảng màu + một ảnh nền đi kèm. Đổi theme là đổi luôn ảnh nền.
 * Ảnh nền được sinh bởi scripts/calendar/make-wallpaper.mjs (bảng màu ở đó phải khớp với ở đây).
 */
export const THEME_IDS = ["matrix", "cyberpunk", "synthwave", "amber", "aurora", "crimson"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export type Theme = {
  id: ThemeId;
  name: string;
  hint: string;
  wallpaper: string;
  /** màu chính (viền, tiêu đề, nút) */
  primary: string;
  /** màu phụ (ngày đang chọn, đường dẫn) */
  secondary: string;
  /** màu Quan trọng / chủ nhật / ngày lễ */
  danger: string;
  /** màu Công việc */
  warn: string;
  /** màu Cá nhân */
  accent: string;
  ink: string;
  /** nền tối của các ô, bảng */
  bg: string;
};

export const DEFAULT_THEME: ThemeId = "matrix";

export const THEMES: Record<ThemeId, Theme> = {
  matrix: { id: "matrix", name: "Matrix", hint: "Xanh lá neon, mưa ký tự", wallpaper: "/wallpapers/hacker-calendar.svg", primary: "#00ff9c", secondary: "#22d3ee", danger: "#ff4d6d", warn: "#ffb020", accent: "#c084fc", ink: "#c8ffe3", bg: "#020c08" },
  cyberpunk: { id: "cyberpunk", name: "Cyberpunk", hint: "Vàng – cyan, Night City", wallpaper: "/wallpapers/calendar-cyberpunk.svg", primary: "#fcee0a", secondary: "#00f0ff", danger: "#ff003c", warn: "#ff9f1c", accent: "#ff2bd6", ink: "#fff7c2", bg: "#0a0212" },
  synthwave: { id: "synthwave", name: "Synthwave", hint: "Hồng – tím, hoàng hôn retro", wallpaper: "/wallpapers/calendar-synthwave.svg", primary: "#ff3cac", secondary: "#7df9ff", danger: "#ff4d6d", warn: "#ffb347", accent: "#b58cff", ink: "#ffe3f4", bg: "#0e0220" },
  amber: { id: "amber", name: "Amber CRT", hint: "Hổ phách, màn hình terminal cổ", wallpaper: "/wallpapers/calendar-amber.svg", primary: "#ffb000", secondary: "#ff7a00", danger: "#ff4d2e", warn: "#ffd86b", accent: "#ffa6c9", ink: "#ffeccb", bg: "#0c0600" },
  aurora: { id: "aurora", name: "Aurora", hint: "Cực quang xanh ngọc, bầu trời đêm", wallpaper: "/wallpapers/calendar-aurora.svg", primary: "#5eead4", secondary: "#818cf8", danger: "#fb7185", warn: "#fcd34d", accent: "#c4b5fd", ink: "#e0fff9", bg: "#020a12" },
  crimson: { id: "crimson", name: "Crimson", hint: "Đỏ máu, trăng đỏ", wallpaper: "/wallpapers/calendar-crimson.svg", primary: "#ff2d55", secondary: "#ff8a00", danger: "#ff2d55", warn: "#ffd166", accent: "#d8a8ff", ink: "#ffe3e8", bg: "#0d0104" },
};

export const isThemeId = (v: unknown): v is ThemeId => typeof v === "string" && (THEME_IDS as readonly string[]).includes(v);

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

/** Biến CSS cho một theme: màu hex + bản "r g b" để CSS viết rgb(var(--x-rgb) / alpha) */
export function themeVars(theme: Theme, withWallpaper: boolean): Record<string, string> {
  return {
    "--green": theme.primary,
    "--green-rgb": rgb(theme.primary),
    "--cyan": theme.secondary,
    "--cyan-rgb": rgb(theme.secondary),
    "--red": theme.danger,
    "--red-rgb": rgb(theme.danger),
    "--amber": theme.warn,
    "--violet": theme.accent,
    "--ink": theme.ink,
    "--bg-rgb": rgb(theme.bg),
    "--wall": withWallpaper ? `url("${theme.wallpaper}")` : "none",
  };
}
