/**
 * Danh sách giao diện. Thêm theme mới: thêm một mục ở đây và một khối `html[data-theme="<id>"]` trong src/app/themes.css.
 * `darkOnly`: theme chỉ có nền tối, nút sáng/tối được ẩn.
 */
export const THEMES = [
  { id: "classic", name: "Mặc định", hint: "Gọn gàng, xanh dương", darkOnly: false, swatch: ["#ffffff", "#2563eb", "#e2e8f0"] },
  { id: "minimal", name: "Tối giản", hint: "Đen trắng, phẳng, ít màu", darkOnly: false, swatch: ["#fafafa", "#171717", "#d4d4d4"] },
  { id: "soft", name: "Kem mềm", hint: "Nền kem, nút nổi, xanh cổ vịt", darkOnly: false, swatch: ["#efe9de", "#155e63", "#d9cfbd"] },
  { id: "ocean", name: "Đại dương", hint: "Xanh biển, kính mờ", darkOnly: false, swatch: ["#e6f4fb", "#0284c7", "#67e8f9"] },
  { id: "candy", name: "Kẹo ngọt", hint: "Pastel tươi, bo tròn", darkOnly: false, swatch: ["#fff1f6", "#db2777", "#c4b5fd"] },
  { id: "hacker", name: "Hacker", hint: "Terminal xanh lá, chữ máy", darkOnly: true, swatch: ["#04120b", "#34f58a", "#0f3d27"] },
  { id: "cyber", name: "Cyberpunk", hint: "Neon hồng và xanh, góc vát", darkOnly: true, swatch: ["#12081f", "#ff2e97", "#22d3ee"] },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const THEME_KEY = "ui-theme";
export const MODE_KEY = "theme"; // "light" | "dark", dùng từ trước

export const isThemeId = (value: unknown): value is ThemeId => THEMES.some((t) => t.id === value);

/**
 * Chạy trước khi vẽ trang (trong Server Component) để không bị chớp màu: đặt data-theme và class dark theo lựa chọn đã lưu.
 */
export const THEME_SCRIPT = `(function(){var e=document.documentElement,t="classic",m=null;try{t=localStorage.getItem("${THEME_KEY}")||"classic";m=localStorage.getItem("${MODE_KEY}")}catch(x){}if(${JSON.stringify(THEMES.map((t) => t.id))}.indexOf(t)<0)t="classic";var only=${JSON.stringify(THEMES.filter((t) => t.darkOnly).map((t) => t.id))}.indexOf(t)>=0;e.setAttribute("data-theme",t);e.classList.toggle("dark",only||m==="dark"||((!m||m==="system")&&window.matchMedia("(prefers-color-scheme: dark)").matches))})();`;

/** Đổi theme ngay trên trang và ghi nhớ trên trình duyệt này. */
export function applyTheme(id: ThemeId) {
  const root = document.documentElement;
  const theme = THEMES.find((t) => t.id === id)!;
  root.setAttribute("data-theme", id);
  let mode: string | null = null;
  try {
    localStorage.setItem(THEME_KEY, id);
    mode = localStorage.getItem(MODE_KEY);
  } catch {
    /* trình duyệt chặn lưu trữ: chỉ áp dụng cho lần xem này */
  }
  root.classList.toggle("dark", theme.darkOnly || mode === "dark" || ((!mode || mode === "system") && window.matchMedia("(prefers-color-scheme: dark)").matches));
}
