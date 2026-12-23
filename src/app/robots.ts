import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return { rules: { userAgent: "*", allow: ["/", "/api/blog-cover/"], disallow: ["/admin", "/account", "/docs/manage", "/tasks", "/voice", "/battleship", "/chess", "/xiangqi", "/api", "/login", "/today", "/tools", "/do-dung", "/flashcards", "/so-dia-chi", "/ghi-chu", "/di-cho", "/thoi-quen", "/team"] }, sitemap: `${base}/sitemap.xml` };
}
