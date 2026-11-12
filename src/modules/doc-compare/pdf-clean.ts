/**
 * Làm sạch nội dung đọc từ PDF trước khi so sánh (thuần tính toán, test được):
 * - bỏ số trang, đầu trang / chân trang lặp lại ở nhiều trang;
 * - nối đoạn văn bị ngắt ở cuối trang với phần tiếp theo ở đầu trang sau.
 * Nhờ vậy PDF so với DOCX của cùng nội dung không bị báo khác vì cách chia trang.
 */
import type { DocBlock } from "./model";

export type PositionedBlock = { block: DocBlock; top: number; bottom: number };
export type PdfPageBlocks = { height: number; blocks: PositionedBlock[] };

const PAGE_ZONE = 0.09;

const furnitureKey = (text: string) =>
  text
    .normalize("NFC")
    .toLocaleLowerCase("vi")
    .replace(/\d+/g, "#")
    .replace(/\s+/g, " ")
    .trim();

const PAGE_NUMBER = /^(?:-\s*)?(?:trang|page|tr\.)?\s*#(?:\s*(?:\/|of|trên|\|)\s*#)?(?:\s*-)?$/;

export function cleanPdfPages(pages: PdfPageBlocks[]): { blocks: DocBlock[]; removed: number } {
  // Đếm các dòng nằm ở vùng đầu/chân trang để tìm đầu trang, chân trang lặp lại.
  const repeats = new Map<string, number>();
  const inZone = (item: PositionedBlock, height: number) => item.top < height * PAGE_ZONE || item.bottom > height * (1 - PAGE_ZONE);
  for (const page of pages) {
    const seen = new Set<string>();
    for (const item of page.blocks) {
      if (item.block.kind !== "paragraph" || !inZone(item, page.height)) continue;
      const key = furnitureKey(item.block.text);
      if (!seen.has(key)) {
        seen.add(key);
        repeats.set(key, (repeats.get(key) ?? 0) + 1);
      }
    }
  }
  const repeatedThreshold = Math.max(2, Math.ceil(pages.length * 0.5));

  let removed = 0;
  const kept: DocBlock[][] = pages.map((page) =>
    page.blocks
      .filter((item) => {
        if (item.block.kind !== "paragraph" || !inZone(item, page.height)) return true;
        const key = furnitureKey(item.block.text);
        const furniture = PAGE_NUMBER.test(key) || (pages.length >= 3 && (repeats.get(key) ?? 0) >= repeatedThreshold);
        if (furniture) removed += 1;
        return !furniture;
      })
      .map((item) => item.block),
  );

  const blocks: DocBlock[] = [];
  kept.forEach((pageBlocks, pageIndex) => {
    pageBlocks.forEach((block, index) => {
      const previous = blocks[blocks.length - 1];
      if (pageIndex > 0 && index === 0 && previous?.kind === "paragraph" && block.kind === "paragraph" && continuesAcrossPage(previous.text, block.text)) {
        blocks[blocks.length - 1] = { ...previous, text: `${previous.text.replace(/[-­]$/, "")}${/[-­]$/.test(previous.text) ? "" : " "}${block.text}` };
        return;
      }
      blocks.push(block);
    });
  });
  return { blocks, removed };
}

/** Đoạn cuối trang chưa kết thúc câu và đoạn đầu trang sau là phần tiếp theo. */
export function continuesAcrossPage(previous: string, next: string): boolean {
  const end = previous.trimEnd();
  const start = next.trimStart();
  if (!end || !start) return false;
  if (/[.!?:;…"”')\]]$/.test(end)) return false;
  if (/^(điều|chương|mục|phần|phụ lục)\s+\S+/i.test(start) || /^(\d+(\.\d+)*[.)]|[a-zđ][.)]|[-•●+*])\s/i.test(start)) return false;
  return /^\p{Ll}/u.test(start) || /[,\-–]$/.test(end);
}
