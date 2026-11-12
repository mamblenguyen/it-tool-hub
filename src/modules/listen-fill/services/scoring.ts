/**
 * Chấm điểm & XP (dùng lại được, không phụ thuộc giao diện).
 * Đúng/sai chỉ dựa trên danh sách đáp án được khai báo — không tự công nhận đáp án "gần đúng".
 */
import type { LanguageCode, Question } from "../types/lesson";
import { diffAnswer, isAcceptedAnswer, type DiffToken } from "../utils/text";

export type AnswerRecord = {
  questionId: string;
  input: string;
  correct: boolean;
  skipped: boolean;
  hintUsed: boolean;
  listens: number;
  timeMs: number;
  xp: number;
};

export type CheckResult = { correct: boolean; diff: { tokens: DiffToken[]; matched: number; total: number } };

export function checkAnswer(question: Question, input: string, language: LanguageCode): CheckResult {
  const options = { language, caseSensitive: question.caseSensitive, strictPunctuation: question.strictPunctuation };
  const accepted = question.acceptedAnswers.length ? question.acceptedAnswers : [question.answer];
  return { correct: isAcceptedAnswer(input, accepted, options), diff: diffAnswer(input, question.answer, options) };
}

/** XP cho một câu: đủ điểm nếu đúng, một nửa nếu đã xem gợi ý, +2 mỗi câu đúng liên tiếp (tối đa +10). */
export function xpFor(question: Question, correct: boolean, hintUsed: boolean, streak: number): number {
  if (!correct) return 0;
  const base = hintUsed ? Math.floor(question.points / 2) : question.points;
  return base + Math.min(10, Math.max(0, streak - 1) * 2);
}

export type Summary = {
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  accuracy: number;
  xp: number;
  maxXp: number;
  bestStreak: number;
  listens: number;
  timeMs: number;
};

export function summarize(questions: Question[], records: AnswerRecord[]): Summary {
  let streak = 0;
  let bestStreak = 0;
  for (const r of records) {
    streak = r.correct ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }
  const correct = records.filter((r) => r.correct).length;
  const skipped = records.filter((r) => r.skipped).length;
  return {
    total: questions.length,
    correct,
    wrong: records.length - correct - skipped,
    skipped,
    accuracy: questions.length ? (correct / questions.length) * 100 : 0,
    xp: records.reduce((sum, r) => sum + r.xp, 0),
    maxXp: questions.reduce((sum, q) => sum + q.points, 0),
    bestStreak,
    listens: records.reduce((sum, r) => sum + r.listens, 0),
    timeMs: records.reduce((sum, r) => sum + r.timeMs, 0),
  };
}

export function formatDuration(ms: number) {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
