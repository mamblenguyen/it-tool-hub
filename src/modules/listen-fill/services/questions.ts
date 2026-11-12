/**
 * Sinh câu hỏi tự động từ transcript cho 4 chế độ chơi (dùng khi người chơi chọn chế độ khác
 * với bộ câu hỏi biên soạn sẵn, và trong Content Studio để tạo nhanh câu hỏi).
 */
import { BLANK, QUESTION_TYPES, type Lesson, type Question, type QuestionType } from "../types/lesson";
import { NO_SPACE_LANGUAGES, segmentWords, splitSentences } from "../utils/text";

export const DEFAULT_POINTS: Record<QuestionType, number> = { "missing-word": 10, "missing-phrase": 15, "full-sentence": 20, dictation: 30 };

/** Từ chức năng tiếng Anh không đáng để luyện nghe. */
const EN_STOP = new Set("a an the and or but so to of in on at by for with from is are was were be been am i you he she it we they me my your our their this that these those do does did have has had not no yes can could will would shall should may might must if as than then there here".split(" "));

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashString(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Từ đáng chọn làm chỗ trống: không phải dấu câu, không quá ngắn, không phải từ chức năng. */
export function isGoodBlank(word: string, language: Lesson["language"]): boolean {
  if (!/[\p{L}\p{N}]/u.test(word)) return false;
  if (NO_SPACE_LANGUAGES.has(language)) return Array.from(word).length >= 2;
  if (language === "en" && EN_STOP.has(word.toLowerCase())) return false;
  return Array.from(word).length >= 3;
}

/** Câu có chỗ trống thay cho đoạn [start, end). */
export function blankOut(text: string, start: number, end: number) {
  return `${text.slice(0, start)}${BLANK}${text.slice(end)}`;
}

export function makeBlankQuestion(lesson: Lesson, text: string, start: number, end: number, id: string, extra: Partial<Question> = {}): Question {
  const answer = text.slice(start, end);
  const type: QuestionType = segmentWords(answer, lesson.locale).filter((s) => s.isWord).length > 1 ? "missing-phrase" : "missing-word";
  return { id, type, text, sentence: blankOut(text, start, end), answer, acceptedAnswers: [answer], points: DEFAULT_POINTS[type], ...extra };
}

export function makeSentenceQuestion(text: string, id: string, type: "full-sentence" | "dictation"): Question {
  return { id, type, text, answer: text, acceptedAnswers: [text], points: DEFAULT_POINTS[type] };
}

/** Sinh bộ câu hỏi cho một chế độ, ổn định theo hạt giống (cùng bài + cùng chế độ → cùng câu hỏi). */
export function generateQuestions(lesson: Lesson, type: QuestionType, seed = hashString(`${lesson.id}:${type}`)): Question[] {
  const random = rng(seed);
  const sentences = splitSentences(lesson.transcript, lesson.locale);
  const id = (n: number) => `${lesson.id}-auto-${type}-${n}`;

  if (type === "dictation") {
    // Chia thành đoạn 2–3 câu để chép chính tả không quá dài.
    const chunks: string[] = [];
    const joiner = NO_SPACE_LANGUAGES.has(lesson.language) ? "" : " ";
    for (let i = 0; i < sentences.length; i += 3) chunks.push(sentences.slice(i, i + 3).join(joiner));
    return chunks.map((chunk, n) => makeSentenceQuestion(chunk, id(n + 1), "dictation"));
  }
  if (type === "full-sentence") return sentences.map((s, n) => makeSentenceQuestion(s, id(n + 1), "full-sentence"));

  const questions: Question[] = [];
  sentences.forEach((sentence, n) => {
    const words = segmentWords(sentence, lesson.locale).filter((s) => s.isWord && isGoodBlank(s.text, lesson.language));
    if (words.length === 0) return;
    if (type === "missing-word") {
      // Ưu tiên từ dài (thường mang nghĩa), chọn ngẫu nhiên trong nửa trên.
      const ranked = [...words].sort((x, y) => Array.from(y.text).length - Array.from(x.text).length);
      const pick = ranked[Math.floor(random() * Math.max(1, Math.ceil(ranked.length / 2)))];
      questions.push(makeBlankQuestion(lesson, sentence, pick.index, pick.index + pick.text.length, id(n + 1)));
      return;
    }
    // missing-phrase: 2–3 từ liên tiếp (gồm khoảng trắng ở giữa), không lấn sang dấu câu.
    const all = segmentWords(sentence, lesson.locale);
    const starts = all.map((s, k) => ({ s, k })).filter(({ s }) => s.isWord && isGoodBlank(s.text, lesson.language));
    for (let attempt = 0; attempt < 6 && starts.length; attempt += 1) {
      const { k } = starts[Math.floor(random() * starts.length)];
      const span = 2 + Math.floor(random() * 2);
      let end = k;
      let count = 0;
      while (end < all.length && count < span) {
        if (all[end].isWord) count += 1;
        else if (!/^\s+$/.test(all[end].text) && !NO_SPACE_LANGUAGES.has(lesson.language)) break;
        else if (NO_SPACE_LANGUAGES.has(lesson.language) && /[\p{P}]/u.test(all[end].text)) break;
        end += 1;
      }
      if (count >= 2) {
        const last = all[end - 1];
        const start = all[k].index;
        const stop = last.index + last.text.length;
        questions.push(makeBlankQuestion(lesson, sentence, start, stop, id(n + 1)));
        return;
      }
    }
  });
  return questions;
}

/** Bộ câu hỏi theo chế độ người chơi chọn: "lesson" = câu hỏi biên soạn sẵn. */
export type PlayMode = "lesson" | QuestionType;
export const PLAY_MODES: Array<{ value: PlayMode; label: string; description: string }> = [
  { value: "lesson", label: "Bài biên soạn", description: "Bộ câu hỏi do người biên tập soạn sẵn (trộn nhiều dạng)." },
  { value: "missing-word", label: "Missing Word", description: "Nghe câu và điền một từ còn thiếu." },
  { value: "missing-phrase", label: "Missing Phrase", description: "Nghe câu và điền cụm 2–3 từ còn thiếu." },
  { value: "full-sentence", label: "Full Sentence", description: "Nghe từng câu rồi gõ lại cả câu." },
  { value: "dictation", label: "Dictation", description: "Nghe cả đoạn và chép chính tả." },
];

export function questionsFor(lesson: Lesson, mode: PlayMode): Question[] {
  if (mode === "lesson") return lesson.questions;
  return QUESTION_TYPES.includes(mode) ? generateQuestions(lesson, mode) : lesson.questions;
}
