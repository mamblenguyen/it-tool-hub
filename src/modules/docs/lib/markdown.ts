import "server-only";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeSlug from "rehype-slug";
import rehypeSanitize, { defaultSchema, type Options as SanitizeOptions } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import { createHighlighter, type Highlighter } from "shiki";
import { visit } from "unist-util-visit";
import { toString } from "hast-util-to-string";
import type { Element, Root, ElementContent } from "hast";

export type TocItem = { id: string; text: string; depth: 2 | 3 };
export type RenderedMarkdown = { html: string; toc: TocItem[] };

const LANGS = [
  "bash", "shell", "json", "javascript", "typescript", "tsx", "jsx", "php", "python",
  "yaml", "http", "sql", "html", "css", "markdown", "diff", "xml",
] as const;
const LANG_ALIASES: Record<string, string> = { js: "javascript", ts: "typescript", sh: "bash", py: "python", yml: "yaml", curl: "bash" };

let highlighterPromise: Promise<Highlighter> | null = null;
function getHighlighter() {
  highlighterPromise ??= createHighlighter({ themes: ["github-light", "github-dark"], langs: [...LANGS] });
  return highlighterPromise;
}

const CALLOUTS = {
  NOTE: "note",
  TIP: "tip",
  IMPORTANT: "important",
  WARNING: "warning",
  CAUTION: "caution",
} as const;

// Raw HTML is never parsed (allowDangerousHtml is off) and the tree is
// sanitised before any trusted post-processing (callouts, Shiki) runs.
const schema: SanitizeOptions = {
  ...defaultSchema,
  clobberPrefix: "",
  attributes: {
    ...defaultSchema.attributes,
    code: [["className", /^language-[\w-]+$/]] as never,
    th: [...(defaultSchema.attributes?.th ?? []), "align"],
    td: [...(defaultSchema.attributes?.td ?? []), "align"],
  },
  protocols: { ...defaultSchema.protocols, href: ["http", "https", "mailto", "tel"], src: ["http", "https"] },
  tagNames: (defaultSchema.tagNames ?? []).filter((t) => !["iframe", "script", "style", "form", "input"].includes(t)),
};

function isElement(n: unknown): n is Element {
  return !!n && typeof n === "object" && (n as Element).type === "element";
}

function calloutPlugin() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "blockquote") return;
      const firstP = node.children.find((c): c is Element => isElement(c) && c.tagName === "p");
      const firstText = firstP?.children[0];
      if (!firstP || !firstText || firstText.type !== "text") return;
      const m = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*\n?/i.exec(firstText.value);
      if (!m) return;
      const kind = CALLOUTS[m[1].toUpperCase() as keyof typeof CALLOUTS];
      firstText.value = firstText.value.slice(m[0].length);
      node.tagName = "div";
      node.properties = { className: ["callout", `callout-${kind}`], role: "note" };
      node.children.unshift({
        type: "element",
        tagName: "p",
        properties: { className: ["callout-title"] },
        children: [{ type: "text", value: kind.charAt(0).toUpperCase() + kind.slice(1) }],
      });
    });
  };
}

function postProcessPlugin(toc: TocItem[], highlighter: Highlighter) {
  return (tree: Root) => {
    visit(tree, "element", (node: Element, index, parent) => {
      if (node.tagName === "h2" || node.tagName === "h3") {
        const id = String(node.properties?.id ?? "");
        if (id) toc.push({ id, text: toString(node), depth: node.tagName === "h2" ? 2 : 3 });
      }
      if (node.tagName === "a") {
        const href = String(node.properties?.href ?? "");
        if (/^https?:/i.test(href)) node.properties = { ...node.properties, rel: ["noopener", "noreferrer", "nofollow"], target: "_blank" };
      }
      if (node.tagName === "table" && parent && typeof index === "number") {
        const wrapper: Element = { type: "element", tagName: "div", properties: { className: ["table-wrap"] }, children: [node] };
        parent.children[index] = wrapper;
        return "skip";
      }
      if (node.tagName === "pre" && parent && typeof index === "number") {
        const code = node.children.find((c): c is Element => isElement(c) && c.tagName === "code");
        if (!code) return;
        const cls = ((code.properties?.className as string[] | undefined) ?? []).find((c) => c.startsWith("language-"));
        const raw = (cls?.slice(9) ?? "text").toLowerCase();
        const lang = LANG_ALIASES[raw] ?? raw;
        const loaded = (LANGS as readonly string[]).includes(lang) ? lang : "text";
        const hast = highlighter.codeToHast(toString(code).replace(/\n$/, ""), {
          lang: loaded,
          themes: { light: "github-light", dark: "github-dark" },
          defaultColor: false,
        });
        const pre = (hast.children[0] as Element) ?? node;
        pre.properties = { ...pre.properties, "data-lang": loaded };
        parent.children[index] = pre as ElementContent;
        return "skip";
      }
    });
  };
}

export async function renderMarkdown(source: string): Promise<RenderedMarkdown> {
  const highlighter = await getHighlighter();
  const toc: TocItem[] = [];
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: false })
    .use(rehypeSlug)
    .use(rehypeSanitize, schema)
    .use(calloutPlugin)
    .use(() => postProcessPlugin(toc, highlighter))
    .use(rehypeStringify)
    .process(source);
  return { html: String(file), toc };
}

/** Highlights a code string to trusted HTML (Shiki escapes the source). */
export async function highlightCode(code: string, lang: string): Promise<string> {
  const highlighter = await getHighlighter();
  const resolved = LANG_ALIASES[lang] ?? lang;
  return highlighter.codeToHtml(code, {
    lang: (LANGS as readonly string[]).includes(resolved) ? resolved : "text",
    themes: { light: "github-light", dark: "github-dark" },
    defaultColor: false,
  });
}
