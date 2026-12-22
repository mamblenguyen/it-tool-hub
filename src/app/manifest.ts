import type { MetadataRoute } from "next";

/**
 * Web App Manifest → IT Tool Hub cài được như một ứng dụng (Chrome / Edge trên Windows, macOS, Linux, ChromeOS, Android;
 * Safari: "Thêm vào màn hình chính" / "Add to Dock"). Next.js phục vụ tại /manifest.webmanifest và tự thêm <link rel="manifest">.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "IT Tool Hub",
    short_name: "Tool Hub",
    description: "Cổng công cụ nội bộ: tài liệu API, công việc, giọng nói, dịch thuật, xử lý ảnh / PDF và trò chơi học tập — một tài khoản cho mọi công cụ.",
    lang: "vi",
    dir: "ltr",
    // điện thoại mở vào /tools, máy tính vào /today (src/app/launch)
    start_url: "/launch",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    // màu theo logo (assets/brand/logo-source.png): thanh tiêu đề cửa sổ ứng dụng và màn hình chờ khi mở
    background_color: "#030722",
    theme_color: "#0b1f7a",
    categories: ["productivity", "utilities", "education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // chuột phải vào biểu tượng ứng dụng (Windows / macOS) hoặc nhấn giữ (Android) để mở nhanh
    shortcuts: [
      { name: "365 Translate Studio", short_name: "Dịch", url: "/translate-studio?source=pwa", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "Công việc", short_name: "Công việc", url: "/tasks?source=pwa", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "Giọng nói", short_name: "Giọng nói", url: "/voice?source=pwa", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "365 Word Quest", short_name: "Word Quest", url: "/word-quest?source=pwa", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
    ],
  };
}
