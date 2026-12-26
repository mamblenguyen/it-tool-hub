import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // microphone=(self): the Voice tool records from the mic; camera=(self): 365 Translate Studio photographs text to
  // translate. Both only for this site (never for embedded third-party frames).
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
];

// xem src/core/features.ts
const feature = (name: string) => process.env[name] || (process.env.VERCEL ? "0" : "1");

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_FEATURE_NEWS: feature("FEATURE_NEWS"),
    NEXT_PUBLIC_FEATURE_ONLINE_GAMES: feature("FEATURE_ONLINE_GAMES"),
  },
  poweredByHeader: false,
  // VPS deployments (deploy/vps, .github/workflows/deploy-vps.yml) ship a self-contained server (`node server.js`)
  // instead of the whole node_modules. Vercel builds leave this unset and behave exactly as before.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  turbopack: {
    resolveAlias: {
      // @mintplex-labs/piper-tts-web (tool Giọng nói) has a Node-only `require("fs")` branch in its wasm loader
      fs: { browser: "./src/core/empty-module.ts" },
    },
  },
  serverExternalPackages: ["shiki"],
  experimental: {
    // Server Actions default to 1MB. OpenAPI files are gzipped in the browser before upload, so a 4.5MB body
    // carries files of 20MB+ (size after decompression: OPENAPI_MAX_MB, see src/lib/import-limits.ts).
    // Do not raise this above 4.5mb on Vercel: the platform rejects larger request bodies anyway.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  // The import guide reads files from /samples at runtime. Serverless bundles only contain files that
  // are statically imported, so these folders must be listed explicitly.
  outputFileTracingIncludes: {
    "/docs/manage/import-guide": ["./samples/**/*"],
    "/api/admin/templates/[file]": ["./samples/**/*"],
    // ảnh bìa bài viết đọc ảnh chụp màn hình bằng readFile (src/modules/blog/cover.tsx): trên Vercel thư mục public
    // không nằm trong hàm, thiếu dòng này thì ảnh bìa mất phần ảnh chụp công cụ
    "/api/blog-cover/*": ["./public/blog-shots/**/*"],
    "/tin-tuc/*/opengraph-image": ["./public/blog-shots/**/*"],
  },
  // trang bán gói đã bỏ: đường dẫn cũ (đã gửi đi, đã đánh dấu) dẫn sang trang ủng hộ
  async redirects() {
    return ["/pricing", "/billing", "/upgrade/:tool"].map((source) => ({ source, destination: "/donate", permanent: false }));
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Service worker (PWA): luôn lấy bản mới nhất, đúng kiểu JS, CSP chặt (src/components/pwa, public/sw.js)
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
