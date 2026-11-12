import { describe, expect, it } from "vitest";
import { renderMarkdown } from "@/modules/docs/lib/markdown";

describe("renderMarkdown", () => {
  it("strips script tags, inline handlers and javascript: URLs", async () => {
    const { html } = await renderMarkdown(
      [
        "<script>alert(1)</script>",
        "<img src=x onerror=alert(1)>",
        "[click](javascript:alert(1))",
        "![x](javascript:alert(1))",
        '<iframe src="https://evil.test"></iframe>',
      ].join("\n\n"),
    );
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/onerror/i);
    expect(html).not.toMatch(/javascript:/i);
    expect(html).not.toMatch(/<iframe/i);
  });

  it("builds a table of contents with stable ids", async () => {
    const { toc, html } = await renderMarkdown("# Title\n\n## First part\n\n### Sub\n\n## Second");
    expect(toc.map((t) => [t.depth, t.text, t.id])).toEqual([
      [2, "First part", "first-part"],
      [3, "Sub", "sub"],
      [2, "Second", "second"],
    ]);
    expect(html).toContain('id="first-part"');
  });

  it("renders callouts, tables and highlighted code", async () => {
    const { html } = await renderMarkdown("> [!WARNING]\n> careful\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nconst a = 1;\n```");
    expect(html).toContain("callout-warning");
    expect(html).toContain("table-wrap");
    expect(html).toContain("shiki");
  });

  it("adds rel to external links", async () => {
    const { html } = await renderMarkdown("[x](https://example.com)");
    expect(html).toContain("noopener");
  });
});
