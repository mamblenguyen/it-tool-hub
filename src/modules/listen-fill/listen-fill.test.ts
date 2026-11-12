import { readFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { buildPackage, createZip, importable, matchAudioFiles, planImport } from "./services/import-export";
import { generateQuestions, questionsFor } from "./services/questions";
import { checkAnswer, summarize, xpFor, type AnswerRecord } from "./services/scoring";
import { parseJsonWithPosition, validateLesson } from "./services/validation";
import { BLANK, type Lesson, type LessonFile, type Manifest } from "./types/lesson";
import { diffAnswer, normalizeAnswer, segmentWords } from "./utils/text";
import { contractionVariants } from "./components/studio/QuestionsEditor";

const DATA = path.resolve(__dirname, "../../../public/listen-fill-data");
const manifest = JSON.parse(readFileSync(path.join(DATA, "manifest.json"), "utf8")) as Manifest;
const files = Object.fromEntries(["english", "japanese", "chinese"].map((f) => [f, JSON.parse(readFileSync(path.join(DATA, `lessons/${f}.json`), "utf8")) as LessonFile]));
const all: Lesson[] = Object.values(files).flatMap((f) => f.lessons);
const lesson = (id: string) => all.find((l) => l.id === id)!;

describe("demo content", () => {
  it("ships 10 English, 5 Japanese and 5 Chinese valid lessons with at least 3 questions each", () => {
    expect(files.english.lessons).toHaveLength(10);
    expect(files.japanese.lessons).toHaveLength(5);
    expect(files.chinese.lessons).toHaveLength(5);
    for (const l of all) {
      const result = validateLesson(l);
      expect(result.issues, l.id).toEqual([]);
      expect(l.questions.length).toBeGreaterThanOrEqual(3);
      expect(l.translation && l.vocabulary.length && l.demo).toBeTruthy();
      expect(l.audio.src).toBeUndefined(); // không có đường dẫn MP3 giả
    }
    expect(new Set(all.map((l) => l.level)).size).toBeGreaterThanOrEqual(4);
  });

  it("keeps the manifest in sync with the lesson files", () => {
    expect(manifest.lessons.map((s) => s.id).sort()).toEqual(all.map((l) => l.id).sort());
    for (const s of manifest.lessons) expect(lesson(s.id).questions.length).toBe(s.questionCount);
  });
});

describe("answer checking", () => {
  const en = { language: "en" as const };

  it("ignores extra spaces, case and punctuation by default but keeps apostrophes and hyphens inside words", () => {
    expect(normalizeAnswer("  The   ROOM. ", en)).toBe("the room");
    expect(normalizeAnswer("Don’t check-in!", en)).toBe("don't check-in");
    expect(normalizeAnswer("15%", en)).toBe("15%");
    expect(normalizeAnswer("1.5", en)).toBe("1.5");
  });

  it("accepts only declared answers — no fuzzy matching", () => {
    const q = lesson("shop-001").questions[3];
    expect(checkAnswer(q, "I'll take the blue one please", "en").correct).toBe(true);
    expect(checkAnswer(q, "I will take the blue one, please.", "en").correct).toBe(true);
    expect(checkAnswer(q, "I'll take the blue one", "en").correct).toBe(false);
    expect(checkAnswer(lesson("hotel-001").questions[0], "rooms", "en").correct).toBe(false);
  });

  it("respects strict punctuation and case options", () => {
    const q = { ...lesson("hotel-001").questions[0], caseSensitive: true, strictPunctuation: true };
    expect(checkAnswer(q, "Room", "en").correct).toBe(false);
    expect(checkAnswer(q, "room.", "en").correct).toBe(false);
    expect(checkAnswer(q, "room", "en").correct).toBe(true);
  });

  it("handles Japanese and Chinese: full-width forms, no spaces, declared alternatives", () => {
    const ja = lesson("ja-hotel-001").questions[1]; // 三時 / 3時 / さんじ
    expect(checkAnswer(ja, "３時", "ja").correct).toBe(true);
    expect(checkAnswer(ja, "さんじ", "ja").correct).toBe(true);
    expect(checkAnswer(ja, "四時", "ja").correct).toBe(false);
    const zh = lesson("zh-hotel-001").questions[3];
    expect(checkAnswer(zh, "这是您的房卡 祝您入住愉快", "zh").correct).toBe(true);
  });

  it("shows a word-level diff for feedback", () => {
    const { tokens, matched, total } = diffAnswer("I take the blue one", "I'll take the blue one, please.", { language: "en" });
    expect([matched, total]).toEqual([4, 6]);
    expect(tokens.filter((t) => t.status === "missing").map((t) => t.text)).toEqual(["i'll", "please"]);
  });

  it("gives XP with hint penalty and streak bonus, and summarises a run", () => {
    const q = lesson("hotel-001").questions[0];
    expect(xpFor(q, true, false, 1)).toBe(10);
    expect(xpFor(q, true, true, 1)).toBe(5);
    expect(xpFor(q, true, false, 4)).toBe(16);
    expect(xpFor(q, false, false, 4)).toBe(0);
    const records: AnswerRecord[] = [
      { questionId: "a", input: "x", correct: true, skipped: false, hintUsed: false, listens: 2, timeMs: 1000, xp: 10 },
      { questionId: "b", input: "", correct: false, skipped: true, hintUsed: false, listens: 1, timeMs: 500, xp: 0 },
    ];
    expect(summarize(lesson("hotel-001").questions.slice(0, 2), records)).toMatchObject({ correct: 1, skipped: 1, wrong: 0, accuracy: 50, xp: 10, listens: 3, bestStreak: 1 });
  });
});

describe("question generation", () => {
  it("creates one missing-word question per sentence whose blank restores the sentence", () => {
    for (const id of ["tech-001", "ja-it-001", "zh-it-001"]) {
      const l = lesson(id);
      const qs = generateQuestions(l, "missing-word");
      expect(qs.length).toBeGreaterThanOrEqual(3);
      for (const q of qs) {
        expect(q.sentence!.replace(BLANK, q.answer)).toBe(q.text);
        expect(/[\p{L}\p{N}]/u.test(q.answer)).toBe(true);
      }
      expect(validateLesson({ ...l, questions: qs }).ok).toBe(true);
    }
  });

  it("skips English function words as blanks and builds phrases of 2–3 words", () => {
    const qs = generateQuestions(lesson("hotel-001"), "missing-word");
    expect(qs.every((q) => !["a", "the", "to", "is", "and"].includes(q.answer.toLowerCase()))).toBe(true);
    const phrases = generateQuestions(lesson("biz-001"), "missing-phrase");
    for (const q of phrases) expect(q.answer.split(" ").length).toBeGreaterThanOrEqual(2);
  });

  it("builds full-sentence and dictation sets and is deterministic", () => {
    const l = lesson("daily-001");
    expect(questionsFor(l, "full-sentence")).toHaveLength(4);
    expect(questionsFor(l, "dictation")[0].text).toContain("I wake up");
    expect(generateQuestions(l, "missing-word")).toEqual(generateQuestions(l, "missing-word"));
    expect(questionsFor(l, "lesson")).toBe(l.questions);
  });

  it("segments Japanese text into words", () => {
    expect(segmentWords("私は毎朝六時に起きます。", "ja-JP").filter((s) => s.isWord).length).toBeGreaterThan(3);
  });

  it("suggests English contraction variants", () => {
    expect(contractionVariants("I'm calling you")).toEqual(["I am calling you"]);
    expect(contractionVariants("I will take it")).toEqual(["I'll take it"]);
  });
});

describe("import / export", () => {
  const good = lesson("hotel-001");

  it("reports JSON syntax errors with line numbers", () => {
    const parsed = parseJsonWithPosition('{\n  "id": "x",\n  oops\n}');
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toMatch(/dòng 3/);
  });

  it("validates each lesson, flags duplicates and never imports invalid data", () => {
    const broken = { ...good, id: "Bad ID", questions: [{ ...good.questions[0], sentence: "no blank here" }] };
    const text = JSON.stringify({ lessons: [good, { ...good, id: "new-001", title: "New" }, broken, { ...good, id: "new-001" }] });
    const plan = planImport(text, new Set(["hotel-001"]));
    expect(plan.error).toBeNull();
    expect(plan.items.map((i) => [i.id, !!i.lesson, i.duplicate, i.duplicateInFile])).toEqual([
      ["hotel-001", true, true, false],
      ["new-001", true, false, true],
      ["Bad ID", false, false, false],
      ["new-001", true, false, true],
    ]);
    expect(plan.items[2].issues.map((i) => i.path)).toEqual(expect.arrayContaining(["id", "questions[0].sentence"]));
    expect(importable(plan, false).map((l) => l.id)).toEqual([]);
    expect(importable(plan, true).map((l) => [l.id, l.status])).toEqual([["hotel-001", "draft"]]);
  });

  it("rejects audio paths from the author's computer", () => {
    const result = validateLesson({ ...good, audio: { mode: "mp3", src: "C:\\Users\\me\\hotel.mp3", ttsEnabled: false } });
    expect(result.ok).toBe(false);
  });

  it("matches MP3 files to lessons by file name", () => {
    const lessons = [good, { ...lesson("travel-001"), audio: { mode: "mp3" as const, ttsEnabled: true } }];
    const { matches, duplicates, lessonsWithoutAudio } = matchAudioFiles(["hotel-001.mp3", "travel-001-v2.MP3", "random.mp3", "hotel-001.mp3"], lessons);
    expect(matches.map((m) => m.lessonId)).toEqual(["hotel-001", "travel-001", null, "hotel-001"]);
    expect(duplicates).toEqual(["hotel-001.mp3"]);
    expect(lessonsWithoutAudio).toEqual([]);
  });

  it("builds a publish package with per-language files, public audio paths and a manifest", async () => {
    const withAudio: Lesson = { ...good, status: "published", audio: { ...good.audio, mode: "auto", src: "idb:k1" } };
    const draft: Lesson = { ...lesson("ja-shop-001"), status: "draft" };
    const audio = new Map([["k1", { name: "hotel.mp3", type: "audio/mpeg", blob: new Blob([new Uint8Array([1, 2, 3])]) }]]);
    const pkg = buildPackage([withAudio, draft, lesson("zh-daily-001")], audio, { onlyPublished: true, generatedAt: "2026-01-01T00:00:00.000Z" });
    expect(pkg.files.map((f) => f.path).sort()).toEqual(["README.txt", "audio/english/hotel-001.mp3", "lessons/chinese.json", "lessons/english.json", "manifest.json"]);
    // Sắp theo mã ngôn ngữ (en trước zh); bài nháp bị loại vì chỉ xuất bài "published".
    expect(pkg.manifest.lessons.map((l) => [l.id, l.hasMp3])).toEqual([
      ["hotel-001", true],
      ["zh-daily-001", false],
    ]);
    const english = JSON.parse(pkg.files.find((f) => f.path === "lessons/english.json")!.content as string) as LessonFile;
    expect(english.lessons[0].audio.src).toBe("/listen-fill-data/audio/english/hotel-001.mp3");
    const zip = await JSZip.loadAsync(await (await createZip(pkg.files)).arrayBuffer());
    expect(Object.keys(zip.files)).toContain("audio/english/hotel-001.mp3");
  });
});
