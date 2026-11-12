// Pure text helpers for 365 Translate Studio (no browser APIs, unit-tested).

export type LanguageCode = "en-US" | "vi-VN";

/** A piece of text sent to a translator in one request, plus the whitespace that followed it in the original. */
export type Piece = { text: string; sep: string };

type SplitOptions = {
  /** Maximum size of one piece, measured with `measure` */
  max: number;
  /** Size function: characters by default, UTF-8 bytes for APIs that limit bytes */
  measure?: (value: string) => number;
  /** Allow several lines in one piece (only for translators that keep "\n" intact) */
  joinLines?: boolean;
};

const encoder = new TextEncoder();
export const utf8Bytes = (value: string) => encoder.encode(value).length;

/** Splits one line into sentence (then word) units that each fit `max`. */
function splitLine(line: string, max: number, measure: (v: string) => number): Piece[] {
  if (measure(line) <= max) return [{ text: line, sep: "" }];
  const sentences = line.split(/(?<=[.!?…;:。！？])\s+/);
  const units: Piece[] = [];
  for (const sentence of sentences) {
    if (measure(sentence) <= max) {
      units.push({ text: sentence, sep: " " });
      continue;
    }
    // a single sentence that is still too long: cut between words
    let current = "";
    for (const word of sentence.split(/\s+/)) {
      const next = current ? `${current} ${word}` : word;
      if (current && measure(next) > max) {
        units.push({ text: current, sep: " " });
        current = word;
      } else {
        current = next;
      }
    }
    if (current) units.push({ text: current, sep: " " });
  }
  units[units.length - 1].sep = "";
  return units;
}

/**
 * Splits text into pieces that fit a translator's request limit while keeping the line structure:
 * translating every piece and joining `translated + sep` rebuilds the original layout.
 */
export function splitIntoPieces(text: string, { max, measure = (v) => v.length, joinLines = false }: SplitOptions): Piece[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const units: Piece[] = [];
  lines.forEach((line, index) => {
    const parts = splitLine(line, max, measure);
    parts[parts.length - 1].sep = index < lines.length - 1 ? "\n" : "";
    units.push(...parts);
  });

  const pieces: Piece[] = [];
  for (const unit of units) {
    const last = pieces[pieces.length - 1];
    const canJoin = last && (last.sep === " " || (joinLines && last.sep === "\n"));
    if (canJoin && measure(last.text + last.sep + unit.text) <= max) {
      last.text = last.text + last.sep + unit.text;
      last.sep = unit.sep;
    } else if (last && !unit.text.trim()) {
      last.sep += unit.text + unit.sep; // blank line: keep it as layout, never send it
    } else {
      pieces.push({ ...unit });
    }
  }
  return pieces;
}

/** Translates every non-blank piece one after another and rebuilds the text. */
export async function translatePieces(pieces: Piece[], translate: (text: string) => Promise<string>, onProgress?: (done: number, total: number) => void) {
  let out = "";
  for (const [index, piece] of pieces.entries()) {
    const leading = piece.text.match(/^\s*/)?.[0] ?? "";
    out += piece.text.trim() ? leading + (await translate(piece.text.trim())).trim() : piece.text;
    out += piece.sep;
    onProgress?.(index + 1, pieces.length);
  }
  return out;
}

const VIETNAMESE_CHARS = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/giu;
const VIETNAMESE_WORDS = /\b(và|của|là|không|có|những|được|cho|với|này|trong|một|các|người|tôi|bạn)\b/giu;

/** Very small EN/VI detector: Vietnamese diacritics or common words. Returns null when unsure. */
export function detectLanguage(text: string): LanguageCode | null {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters < 8) return null;
  const marks = text.match(VIETNAMESE_CHARS)?.length ?? 0;
  const words = text.match(VIETNAMESE_WORDS)?.length ?? 0;
  if (marks / letters > 0.04 || words >= 2) return "vi-VN";
  if (marks === 0 && words === 0) return "en-US";
  return null;
}

export const countWords = (value: string) => {
  const trimmed = value.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
};
