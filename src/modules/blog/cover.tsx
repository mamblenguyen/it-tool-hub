import { ImageResponse } from "next/og";

export const COVER_SIZE = { width: 1200, height: 630 };

/** Ảnh bìa vẽ từ đúng chữ của bài (không dùng AI vẽ ảnh nên tiếng Việt không bao giờ sai chính tả). */
export function coverImage(title: string, keyword: string) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, color: "#f6f2ea", background: "linear-gradient(135deg, #0b3b3f 0%, #12575c 55%, #1d4ed8 100%)" }}>
        <div style={{ display: "flex", fontSize: 30, letterSpacing: 4, opacity: 0.85 }}>IT TOOL HUB · TIN TỨC</div>
        <div style={{ display: "flex", fontSize: title.length > 55 ? 58 : 70, lineHeight: 1.2 }}>{title.slice(0, 140)}</div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}>
          <div style={{ display: "flex", background: "#f6f2ea", color: "#12575c", borderRadius: 999, padding: "10px 28px" }}>{keyword.slice(0, 40) || "Công cụ hằng ngày"}</div>
          <div style={{ display: "flex", alignItems: "center", opacity: 0.85 }}>{(process.env.SITE_URL ?? "").replace(/^https?:\/\//, "")}</div>
        </div>
      </div>
    ),
    COVER_SIZE,
  );
}
