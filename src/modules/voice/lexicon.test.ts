import { describe, expect, it } from "vitest";
import {
  buildLexicon,
  correctTranscript,
  isEnglishSentence,
  isVietnameseSyllable,
  looksForeign,
  prepareSpeech,
  spellAcronym,
  spokenText,
  vietnamize,
} from "./lexicon";

const lex = buildLexicon([]);
const say = (s: string) => spokenText(vietnamize(s, lex));

describe("isVietnameseSyllable / looksForeign", () => {
  it("accepts Vietnamese syllables with or without tone marks", () => {
    for (const w of ["tim", "chuyển", "nghiêng", "khuya", "meo", "gió", "Kiểm", "quyết", "toi"]) expect(isVietnameseSyllable(w), w).toBe(true);
  });
  it("rejects English words", () => {
    for (const w of ["email", "server", "file", "deadline", "code", "Jira", "ceo"]) expect(looksForeign(w), w).toBe(true);
  });
  it("never flags words with Vietnamese marks or numbers", () => {
    expect(looksForeign("được")).toBe(false);
    expect(looksForeign("2024")).toBe(false);
  });
});

describe("vietnamize (TTS)", () => {
  it("replaces dictionary words, keeping punctuation and Vietnamese text", () => {
    expect(say("Gửi email cho team trước deadline nhé!")).toBe("Gửi i meo cho tim trước đét lai nhé!");
  });
  it("matches case-insensitively, plurals and multi-word phrases", () => {
    expect(say("Hai EMAILS mới")).toBe("Hai i meo mới");
    expect(say("Nhớ check-in lúc 8h")).toBe("Nhớ chéc in lúc 8h");
    expect(say("Dùng Node.js và Next.js")).toBe("Dùng nốt giây ét và nếch giây ét");
  });
  it("matches all-caps acronyms only when written in caps", () => {
    expect(say("Phòng IT gọi API")).toBe("Phòng ai ti gọi ây pi ai");
    expect(say("ai làm việc này")).toBe("ai làm việc này");
  });
  it("spells unknown acronyms letter by letter", () => {
    expect(spellAcronym("B2B")).toBe("bi hai bi");
    expect(say("Dự án XYZ")).toBe("Dự án ích oai dét");
  });
  it("does not spell all-caps Vietnamese headings", () => {
    expect(say("THONG BAO CONG TY")).toBe("THONG BAO CONG TY");
  });
  it("flags English words that are not in the dictionary", () => {
    const parts = vietnamize("Mở Salesforce lên", lex);
    expect(parts.find((p) => p.kind === "unknown")?.text).toBe("Salesforce");
  });
  it("lets custom entries override built-in ones", () => {
    const mine = buildLexicon([{ word: "email", say: "e meo" }, { word: "Salesforce", say: "seo phót" }]);
    expect(spokenText(vietnamize("email Salesforce", mine))).toBe("e meo seo phót");
  });
});

describe("prepareSpeech", () => {
  it("routes whole English sentences to the English voice only when enabled", () => {
    const pieces = ["Xin chào cả nhóm.", "Please review this document before Friday."];
    expect(prepareSpeech(pieces, lex, { english: true }).map((s) => s.lang)).toEqual(["vi", "en"]);
    expect(prepareSpeech(pieces, lex, { english: false }).map((s) => s.lang)).toEqual(["vi", "vi"]);
  });
  it("keeps mixed sentences Vietnamese", () => {
    expect(isEnglishSentence("Anh gửi email cho team nhé")).toBe(false);
    expect(isEnglishSentence("Thank you")).toBe(false); // quá ngắn
    expect(isEnglishSentence("We will deploy the new version tonight")).toBe(true);
  });
});

describe("correctTranscript (STT)", () => {
  it("turns Vietnamised English back into the original words, ignoring tone marks and hyphens", () => {
    const r = correctTranscript("Gửi i-meo trước Đét lại cho ây pi ai mới", lex);
    expect(r.text).toBe("Gửi email trước deadline cho API mới");
    expect(r.corrections.map((c) => c.to).sort()).toEqual(["API", "deadline", "email"]);
  });
  it("leaves real Vietnamese words alone", () => {
    const text = "Tim tôi đập nhanh, áo phai màu, ai cũng biết";
    expect(correctTranscript(text, lex).text).toBe(text);
  });
  it("uses custom entries, including single-syllable ones the user asked for", () => {
    const mine = buildLexicon([{ word: "Jira", say: "gia ra", heard: "dia ra, gi ra" }, { word: "Vercel", say: "vơ xeo" }]);
    expect(correctTranscript("Mở dia ra và vơ-xeo", mine).text).toBe("Mở Jira và Vercel");
  });
});
