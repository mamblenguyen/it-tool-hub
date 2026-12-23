import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic redirect only: visitors without a session cookie are sent to /login before a protected page
 * renders. It is NOT the authorisation mechanism — every page, Server Action and Route Handler verifies the
 * session and the user's role in the tool itself (see src/core/auth/session.ts).
 *
 * The home page "/" is public: visitors see the introduction and the price list (src/app/(hub)/page.tsx).
 * Public docs (/docs/<space>) stay reachable without signing in, like in Docs-api.
 */
export function proxy(req: NextRequest) {
  if (!req.cookies.has("hub_session")) {
    const url = req.nextUrl.clone();
    const next = req.nextUrl.pathname + req.nextUrl.search;
    url.pathname = "/login";
    url.search = next === "/" ? "" : `?next=${encodeURIComponent(next)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/today", "/tools", "/dashboard/:path*", "/reminders/:path*", "/expense/:path*", "/qr-pay/:path*", "/split-bill/:path*", "/scan-pdf/:path*", "/color-picker/:path*", "/qr-maker/:path*", "/id-photo/:path*", "/lucky-wheel/:path*", "/do-dung/:path*", "/flashcards/:path*", "/so-dia-chi/:path*", "/ghi-chu/:path*", "/di-cho/:path*", "/thoi-quen/:path*", "/team/:path*", "/account/:path*","/admin/:path*", "/docs/manage/:path*", "/tasks/:path*", "/calendar/:path*", "/news/:path*","/voice/:path*", "/image-studio/:path*", "/project-analyzer/:path*", "/dev-studio/:path*", "/db-studio/:path*", "/pdf-to-word/:path*", "/doc-compare/:path*", "/translate-studio/:path*", "/ai-image-studio/:path*", "/speed-typing/:path*", "/listen-fill/:path*", "/word-quest/:path*", "/battleship/:path*", "/chess/:path*", "/xiangqi/:path*"],
};
