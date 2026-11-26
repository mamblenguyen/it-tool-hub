import type { ReactNode } from "react";
import { cn } from "@/core/utils";

/**
 * Hiển thị văn bản kiểu markdown đơn giản do Claude viết: **đậm**, `mã`, danh sách gạch đầu dòng / đánh số, tiêu đề.
 * Chỉ tạo phần tử React (không dùng dangerouslySetInnerHTML) nên nội dung từ worker không chèn được HTML.
 */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).map((p, i) => {
    if (p.length > 4 && p.startsWith("**") && p.endsWith("**")) return <strong key={i} className="font-semibold text-foreground">{p.slice(2, -2)}</strong>;
    if (p.length > 2 && p.startsWith("`") && p.endsWith("`")) return <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground">{p.slice(1, -1)}</code>;
    return p;
  });
}

type Block = { kind: "p"; text: string } | { kind: "h"; text: string } | { kind: "ul" | "ol"; items: string[] };

function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    const heading = line.match(/^#{1,4}\s+(.*)$/) ?? line.match(/^\*\*([^*]+?):?\*\*:?\s*$/);
    const last = blocks[blocks.length - 1];
    if (bullet) {
      if (last?.kind === "ul") last.items.push(bullet[1]);
      else blocks.push({ kind: "ul", items: [bullet[1]] });
    } else if (numbered) {
      if (last?.kind === "ol") last.items.push(numbered[1]);
      else blocks.push({ kind: "ol", items: [numbered[1]] });
    } else if (heading) blocks.push({ kind: "h", text: heading[1] });
    else blocks.push({ kind: "p", text: line.trim() });
  }
  return blocks;
}

export function MarkdownLite({ text, className }: { text: string; className?: string }) {
  const blocks = toBlocks(text);
  if (!blocks.length) return null;
  return (
    <div className={cn("space-y-1.5 text-sm leading-relaxed text-muted-foreground", className)}>
      {blocks.map((b, i) => {
        if (b.kind === "h") return <p key={i} className="pt-1 text-xs font-semibold uppercase tracking-wide text-foreground/80">{inline(b.text)}</p>;
        if (b.kind === "p") return <p key={i}>{inline(b.text)}</p>;
        const Tag = b.kind;
        return (
          <Tag key={i} className={cn("space-y-1 pl-5", b.kind === "ul" ? "list-disc" : "list-decimal")}>
            {b.items.map((it, j) => <li key={j} className="pl-0.5">{inline(it)}</li>)}
          </Tag>
        );
      })}
    </div>
  );
}
