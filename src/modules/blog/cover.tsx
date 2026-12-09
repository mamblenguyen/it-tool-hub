/* eslint-disable @next/next/no-img-element -- ImageResponse (satori) cần thẻ img thường */
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { pickShot } from "./cover-model";

export const COVER_SIZE = { width: 1200, height: 630 };

export type CoverBg = { bytes: Uint8Array; mime: string } | null;

/** Ảnh chụp màn hình thật của Hub; không có file thì bỏ qua (bố cục chỉ còn chữ). */
async function shotDataUrl(name: string): Promise<string | null> {
  try {
    const file = await readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "blog-shots", `${name}.jpg`));
    return `data:image/jpeg;base64,${file.toString("base64")}`;
  } catch {
    return null;
  }
}

const dataUrl = (bg: NonNullable<CoverBg>) => `data:${bg.mime};base64,${Buffer.from(bg.bytes).toString("base64")}`;

/**
 * Ảnh bìa: nền ảnh AI (nếu có) + ảnh chụp màn hình thật của công cụ + chữ do máy chủ vẽ.
 * Chữ không do AI vẽ nên tiếng Việt không bao giờ sai chính tả.
 */
export async function coverImage(title: string, keyword: string, bg: CoverBg = null) {
  const shot = await shotDataUrl(pickShot(title, keyword));
  const site = (process.env.SITE_URL ?? "").replace(/^https?:\/\//, "");
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", color: "#f6f2ea", background: "linear-gradient(135deg, #0b3b3f 0%, #12575c 55%, #1d4ed8 100%)" }}>
        {bg ? <img src={dataUrl(bg)} alt="" width={1200} height={630} style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, objectFit: "cover" }} /> : null}
        <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, display: "flex", background: bg ? "linear-gradient(90deg, rgba(6,32,36,0.94) 0%, rgba(6,32,36,0.82) 50%, rgba(6,32,36,0.3) 100%)" : "transparent" }} />
        <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", width: shot ? 640 : 1200, height: 630, padding: 64 }}>
          <div style={{ display: "flex", fontSize: 26, letterSpacing: 4, opacity: 0.9 }}>IT TOOL HUB · TIN TỨC</div>
          <div style={{ display: "flex", fontSize: title.length > 70 ? 44 : title.length > 50 ? 52 : 62, lineHeight: 1.2, fontWeight: 700 }}>{title.slice(0, 120)}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 24 }}>
            <div style={{ display: "flex", background: "#f6f2ea", color: "#12575c", borderRadius: 999, padding: "8px 24px" }}>{keyword.slice(0, 32) || "Công cụ hằng ngày"}</div>
            <div style={{ display: "flex", opacity: 0.85 }}>{site}</div>
          </div>
        </div>
        {shot ? (
          <div style={{ position: "absolute", left: 650, top: 118, width: 490, display: "flex", flexDirection: "column", borderRadius: 18, overflow: "hidden", boxShadow: "0 24px 60px rgba(0,0,0,0.5)", background: "#10242a" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, height: 34, padding: "0 14px", background: "#10242a" }}>
              <div style={{ display: "flex", width: 11, height: 11, borderRadius: 99, background: "#ff5f57" }} />
              <div style={{ display: "flex", width: 11, height: 11, borderRadius: 99, background: "#febc2e" }} />
              <div style={{ display: "flex", width: 11, height: 11, borderRadius: 99, background: "#28c840" }} />
            </div>
            <img src={shot} alt="" width={490} height={340} style={{ width: 490, height: 340, objectFit: "cover", objectPosition: "top" }} />
          </div>
        ) : null}
      </div>
    ),
    COVER_SIZE,
  );
}
