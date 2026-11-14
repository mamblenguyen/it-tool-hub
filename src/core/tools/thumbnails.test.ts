import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TOOLS } from "@/core/tools/registry";

const PUBLIC = path.resolve(__dirname, "../../../public");
const files = [...TOOLS.map((t) => ({ key: t.key, href: t.href, src: "thumbnail" in t ? t.thumbnail : undefined })), { key: "admin", href: "/admin", src: "/thumbnails/admin.svg" }];

describe("home page thumbnails", () => {
  it.each(files)("$key has a thumbnail served outside its own route (not caught by the login proxy)", ({ key, href, src }) => {
    expect(src, key).toBeTruthy();
    expect(existsSync(path.join(PUBLIC, src!)), src).toBe(true);
    // ảnh nằm dưới route của tool (vd. /word-quest/...) sẽ bị proxy chuyển hướng về trang đăng nhập
    expect(src!.startsWith(`${href}/`)).toBe(false);
  });

  it.each(files)("$key thumbnail is a well-formed SVG", ({ src }) => {
    const svg = readFileSync(path.join(PUBLIC, src!), "utf8");
    expect(svg).toMatch(/^<svg[\s\S]*<\/svg>\s*$/);
    expect(svg).toContain('viewBox="0 0 400 200"');
    // "&" chưa escape làm hỏng XML → ảnh không hiển thị (lỗi đã gặp với "NGHE & ĐIỀN TỪ")
    expect(svg).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;)/);
    const open = svg.match(/<(?![/!?])[a-zA-Z][^>]*[^/]>/g)?.length ?? 0;
    const close = svg.match(/<\/[a-zA-Z]+>/g)?.length ?? 0;
    expect(open).toBe(close);
  });
});
