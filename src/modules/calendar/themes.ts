/**
 * Chủ đề (topic) → theme: mỗi chủ đề là một phong cách giao diện, bên trong có nhiều theme (bảng màu + ảnh nền riêng).
 * Đổi theme là đổi luôn ảnh nền; trên app desktop còn đổi được cả hình nền màn hình Windows.
 * Ảnh nền do scripts/calendar/make-wallpaper.mjs sinh (bảng màu hacker ở đó phải khớp với ở đây).
 */
export const TOPIC_IDS = ["hacker", "space", "nature", "minimal"] as const;
export type TopicId = (typeof TOPIC_IDS)[number];

export const TOPICS: Record<TopicId, { name: string; hint: string; /** terminal: font mono, dòng lệnh; clean: giao diện thường */ ui: "terminal" | "clean" }> = {
  hacker: { name: "Hacker", hint: "Terminal, chữ neon, mưa ký tự", ui: "terminal" },
  space: { name: "Vũ trụ", hint: "Tinh vân, hành tinh, nhật thực", ui: "clean" },
  nature: { name: "Thiên nhiên", hint: "Rừng, biển, núi tuyết, hoa anh đào", ui: "clean" },
  minimal: { name: "Tối giản", hint: "Phẳng, nhẹ, có cả nền sáng", ui: "clean" },
};

export const THEME_IDS = ["matrix", "cyberpunk", "synthwave", "amber", "aurora", "crimson", "nebula", "galaxy", "eclipse", "mars", "forest", "sunset", "snow", "sakura", "graphite", "paper", "ocean", "pastel"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export type Theme = {
  id: ThemeId;
  topic: TopicId;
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
  /** nền của các ô, bảng */
  bg: string;
  /** theme sáng (chữ tối trên nền sáng) */
  light?: boolean;
};

export const DEFAULT_THEME: ThemeId = "matrix";

const T = (id: ThemeId, topic: TopicId, name: string, hint: string, file: string, c: [string, string, string, string, string, string, string], light = false): Theme => ({
  id, topic, name, hint, wallpaper: `/wallpapers/${file}`, primary: c[0], secondary: c[1], danger: c[2], warn: c[3], accent: c[4], ink: c[5], bg: c[6], light,
});

// màu: [chính, phụ, nguy hiểm, cảnh báo, nhấn, chữ, nền]
export const THEMES: Record<ThemeId, Theme> = {
  matrix: T("matrix", "hacker", "Matrix", "Xanh lá neon, mưa ký tự", "hacker-calendar.svg", ["#00ff9c", "#22d3ee", "#ff4d6d", "#ffb020", "#c084fc", "#c8ffe3", "#020c08"]),
  cyberpunk: T("cyberpunk", "hacker", "Cyberpunk", "Vàng – cyan, Night City", "calendar-cyberpunk.svg", ["#fcee0a", "#00f0ff", "#ff003c", "#ff9f1c", "#ff2bd6", "#fff7c2", "#0a0212"]),
  synthwave: T("synthwave", "hacker", "Synthwave", "Hồng – tím, hoàng hôn retro", "calendar-synthwave.svg", ["#ff3cac", "#7df9ff", "#ff4d6d", "#ffb347", "#b58cff", "#ffe3f4", "#0e0220"]),
  amber: T("amber", "hacker", "Amber CRT", "Hổ phách, màn hình terminal cổ", "calendar-amber.svg", ["#ffb000", "#ff7a00", "#ff4d2e", "#ffd86b", "#ffa6c9", "#ffeccb", "#0c0600"]),
  aurora: T("aurora", "hacker", "Aurora", "Cực quang xanh ngọc, bầu trời đêm", "calendar-aurora.svg", ["#5eead4", "#818cf8", "#fb7185", "#fcd34d", "#c4b5fd", "#e0fff9", "#020a12"]),
  crimson: T("crimson", "hacker", "Crimson", "Đỏ máu, trăng đỏ", "calendar-crimson.svg", ["#ff2d55", "#ff8a00", "#ff2d55", "#ffd166", "#d8a8ff", "#ffe3e8", "#0d0104"]),

  nebula: T("nebula", "space", "Tinh vân", "Hồng tím, hành tinh góc màn hình", "calendar-nebula.svg", ["#f472b6", "#a78bfa", "#fb7185", "#fbbf24", "#67e8f9", "#fdf2ff", "#0b0616"]),
  galaxy: T("galaxy", "space", "Thiên hà", "Xanh dương, hành tinh có vành đai", "calendar-galaxy.svg", ["#60a5fa", "#22d3ee", "#f87171", "#fbbf24", "#c4b5fd", "#eaf3ff", "#050a1c"]),
  eclipse: T("eclipse", "space", "Nhật thực", "Vành nhật hoa cam trên nền đen", "calendar-eclipse.svg", ["#fb923c", "#fde68a", "#ef4444", "#fbbf24", "#fda4af", "#fff3e6", "#090502"]),
  mars: T("mars", "space", "Sao Hoả", "Bề mặt đỏ cam, mặt trăng nhỏ", "calendar-mars.svg", ["#f97316", "#fdba74", "#ef4444", "#fcd34d", "#f0abfc", "#ffeadb", "#0f0502"]),

  forest: T("forest", "nature", "Rừng sương", "Đồi xanh, rừng thông, bình minh", "calendar-forest.svg", ["#86efac", "#fde68a", "#fca5a5", "#fcd34d", "#c4b5fd", "#ecfdf0", "#04120a"]),
  sunset: T("sunset", "nature", "Hoàng hôn biển", "Mặt trời lặn trên biển", "calendar-sunset.svg", ["#fb923c", "#f472b6", "#fb7185", "#fde047", "#c4b5fd", "#fff1e6", "#1a0a14"]),
  snow: T("snow", "nature", "Núi tuyết", "Đỉnh tuyết, trăng sáng, tuyết rơi", "calendar-snow.svg", ["#7dd3fc", "#c7d2fe", "#fda4af", "#fde68a", "#d8b4fe", "#eef7ff", "#06121f"]),
  sakura: T("sakura", "nature", "Hoa anh đào", "Cành anh đào, núi Phú Sĩ, cánh hoa rơi", "calendar-sakura.svg", ["#f9a8d4", "#a5b4fc", "#fb7185", "#fcd34d", "#c4b5fd", "#fff0f6", "#170a14"]),

  graphite: T("graphite", "minimal", "Than chì", "Tối, vệt sáng xanh – tím", "calendar-graphite.svg", ["#60a5fa", "#a1a1aa", "#f87171", "#fbbf24", "#c084fc", "#f4f4f5", "#0c0d10"]),
  paper: T("paper", "minimal", "Giấy", "Nền sáng màu giấy, chữ tối", "calendar-paper.svg", ["#0f766e", "#2563eb", "#dc2626", "#b45309", "#7c3aed", "#1f2937", "#fbf8f1"], true),
  ocean: T("ocean", "minimal", "Sóng biển", "Các lớp sóng xanh", "calendar-ocean.svg", ["#38bdf8", "#2dd4bf", "#fb7185", "#fbbf24", "#a78bfa", "#e6f6ff", "#04101f"]),
  pastel: T("pastel", "minimal", "Pastel", "Nền sáng nhiều màu dịu", "calendar-pastel.svg", ["#7c5cff", "#db2777", "#e11d48", "#b45309", "#0d9488", "#2a2440", "#fdf7ff"], true),
};

export const themesOf = (topic: TopicId): Theme[] => THEME_IDS.map((id) => THEMES[id]).filter((t) => t.topic === topic);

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
    "--scheme": theme.light ? "light" : "dark",
  };
}
