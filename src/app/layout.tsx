import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { PwaProvider } from "@/components/pwa/PwaProvider";

const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin", "vietnamese"], variable: "--font-mono" });

const siteUrl = process.env.SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "IT Tool Hub", template: "%s · IT Tool Hub" },
  description: "Cổng công cụ nội bộ: tài liệu API, quản lý công việc, giọng nói — dùng chung một tài khoản",
  applicationName: "IT Tool Hub",
  // iPhone / iPad: tên và kiểu thanh trạng thái khi mở từ màn hình chính (manifest + icon do app/manifest.ts, app/icon.png, app/apple-icon.png)
  appleWebApp: { capable: true, title: "Tool Hub", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b14" },
  ],
};

// Runs before first paint so there is no light/dark flash. It lives in a Server Component on purpose:
// scripts rendered by Client Components trigger a React warning and never execute.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");var d=t==="dark"||((!t||t==="system")&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning className={`${inter.variable} ${mono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      {/* Browser extensions (password managers, translators…) inject attributes such as `location="…"`
          into <body> before React hydrates; ignore attribute mismatches on this element only. */}
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        {children}
        <PwaProvider />
      </body>
    </html>
  );
}
