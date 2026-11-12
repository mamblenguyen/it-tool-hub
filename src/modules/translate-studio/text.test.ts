import { describe, expect, it } from "vitest";
import { detectLanguage, splitIntoPieces, translatePieces, utf8Bytes } from "./text";

const rebuild = (pieces: { text: string; sep: string }[]) => pieces.map((p) => p.text + p.sep).join("");

describe("splitIntoPieces", () => {
  it("keeps short text as a single piece", () => {
    expect(splitIntoPieces("Hello world.", { max: 100 })).toEqual([{ text: "Hello world.", sep: "" }]);
  });

  it("keeps each line separate unless joinLines is set", () => {
    const text = "Line one.\nLine two.\n\nLine three.";
    const perLine = splitIntoPieces(text, { max: 100 });
    expect(perLine.map((p) => p.text)).toEqual(["Line one.", "Line two.", "Line three."]);
    expect(rebuild(perLine)).toBe(text);

    const joined = splitIntoPieces(text, { max: 100, joinLines: true });
    expect(joined).toHaveLength(1);
    expect(rebuild(joined)).toBe(text);
  });

  it("splits long lines by sentence, then by word, and never exceeds the limit", () => {
    const text = `${"This is a sentence. ".repeat(20).trim()}\n${"word ".repeat(80).trim()}`;
    const pieces = splitIntoPieces(text, { max: 60 });
    expect(pieces.every((p) => p.text.length <= 60)).toBe(true);
    expect(rebuild(pieces).replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " "));
  });

  it("can measure UTF-8 bytes for byte-limited APIs", () => {
    const text = "Xin chào các bạn, đây là một đoạn văn bản tiếng Việt khá dài. ".repeat(10);
    const pieces = splitIntoPieces(text, { max: 120, measure: utf8Bytes });
    expect(pieces.every((p) => utf8Bytes(p.text) <= 120)).toBe(true);
  });
});

describe("translatePieces", () => {
  it("translates non-blank pieces and keeps the layout", async () => {
    const pieces = splitIntoPieces("a\n\nb", { max: 10 });
    const out = await translatePieces(pieces, async (t) => t.toUpperCase());
    expect(out).toBe("A\n\nB");
  });
});

describe("detectLanguage", () => {
  it("detects Vietnamese and English", () => {
    expect(detectLanguage("Xin chào, hôm nay trời đẹp quá.")).toBe("vi-VN");
    expect(detectLanguage("Please restart the server after deploying.")).toBe("en-US");
    expect(detectLanguage("ok")).toBeNull();
  });
});
