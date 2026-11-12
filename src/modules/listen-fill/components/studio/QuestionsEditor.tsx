"use client";

/**
 * Soạn câu hỏi: bấm vào từ trong transcript để tạo câu "điền từ" (Shift + bấm để chọn cả cụm),
 * tạo câu gõ lại / chép chính tả, sinh tự động, rồi sửa tay từng câu; kéo thả để sắp xếp.
 */
import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Copy, GripVertical, Plus, Trash2, Wand2 } from "lucide-react";
import { DEFAULT_POINTS, generateQuestions, isGoodBlank, makeBlankQuestion, makeSentenceQuestion } from "../../services/questions";
import type { ValidationIssue } from "../../services/validation";
import { BLANK, QUESTION_TYPES, QUESTION_TYPE_LABEL, type Lesson, type Question, type QuestionType } from "../../types/lesson";
import { NO_SPACE_LANGUAGES, segmentWords, splitSentences } from "../../utils/text";

const CONTRACTIONS: Array<[string, string]> = [
  ["I'm", "I am"], ["you're", "you are"], ["we're", "we are"], ["they're", "they are"], ["he's", "he is"], ["she's", "she is"], ["it's", "it is"],
  ["I'll", "I will"], ["you'll", "you will"], ["we'll", "we will"], ["they'll", "they will"], ["I've", "I have"], ["we've", "we have"], ["I'd", "I would"],
  ["don't", "do not"], ["doesn't", "does not"], ["didn't", "did not"], ["can't", "cannot"], ["won't", "will not"], ["isn't", "is not"], ["aren't", "are not"],
  ["wasn't", "was not"], ["weren't", "were not"], ["couldn't", "could not"], ["shouldn't", "should not"], ["wouldn't", "would not"], ["let's", "let us"], ["that's", "that is"],
];

/** Dạng viết tắt ↔ viết đầy đủ của câu tiếng Anh (để khai báo thêm đáp án hợp lệ). */
export function contractionVariants(text: string): string[] {
  const variants = new Set<string>();
  for (const [short, long] of CONTRACTIONS) {
    const reShort = new RegExp(`\\b${short.replace("'", "['’]")}\\b`, "i");
    const reLong = new RegExp(`\\b${long}\\b`, "i");
    const keepCase = (match: string, replacement: string) => (match[0] === match[0].toUpperCase() ? replacement[0].toUpperCase() + replacement.slice(1) : replacement);
    if (reShort.test(text)) variants.add(text.replace(reShort, (m) => keepCase(m, long)));
    if (reLong.test(text)) variants.add(text.replace(reLong, (m) => keepCase(m, short)));
  }
  variants.delete(text);
  return [...variants];
}

type Props = { lesson: Lesson; issues: ValidationIssue[]; onChange: (questions: Question[]) => void };

export function QuestionsEditor({ lesson, issues, onChange }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const [selection, setSelection] = useState<{ sentence: number; from: number; to: number } | null>(null);
  const [autoType, setAutoType] = useState<QuestionType>("missing-word");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const questions = lesson.questions;
  const sentences = useMemo(() => splitSentences(lesson.transcript, lesson.locale), [lesson.transcript, lesson.locale]);
  const tokenized = useMemo(() => sentences.map((s) => segmentWords(s, lesson.locale)), [sentences, lesson.locale]);

  const nextId = (offset = 0) => {
    const max = questions.reduce((m, q) => Math.max(m, Number(q.id.match(/-q(\d+)$/)?.[1] ?? 0)), 0);
    return `${lesson.id || "bai"}-q${max + 1 + offset}`;
  };
  const add = (list: Question[]) => {
    onChange([...questions, ...list]);
    setOpen(list[list.length - 1]?.id ?? null);
  };
  const update = (index: number, patch: Partial<Question>) => onChange(questions.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= questions.length) return;
    const list = [...questions];
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
    onChange(list);
  };

  const createFromSelection = () => {
    if (!selection) return;
    const tokens = tokenized[selection.sentence];
    const from = tokens[Math.min(selection.from, selection.to)];
    const to = tokens[Math.max(selection.from, selection.to)];
    add([makeBlankQuestion(lesson, sentences[selection.sentence], from.index, to.index + to.text.length, nextId())]);
    setSelection(null);
  };

  const issuesFor = (i: number) => issues.filter((issue) => issue.path.startsWith(`questions[${i}]`));
  const field = "w-full rounded-lg border bg-background px-2 py-1.5 text-sm outline-none focus:border-violet-500";

  return (
    <div className="space-y-4">
      <div className="rounded-xl border p-3">
        <p className="text-sm font-medium">Tạo câu hỏi từ transcript</p>
        <p className="text-xs text-muted-foreground">Bấm một từ để chọn, Shift + bấm từ khác để chọn cả cụm, rồi bấm “Tạo câu điền từ”. Từ quá ngắn / từ chức năng được làm mờ (vẫn chọn được).</p>
        {sentences.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Nhập transcript ở trên trước.</p>
        ) : (
          <ol className="mt-3 space-y-2">
            {sentences.map((sentence, si) => (
              <li key={si} className="flex flex-wrap items-start gap-2">
                <p className="flex-1 leading-8" lang={lesson.locale}>
                  {tokenized[si].map((token, ti) => {
                    if (!token.isWord) return <span key={ti}>{token.text}</span>;
                    const selected = selection?.sentence === si && ti >= Math.min(selection.from, selection.to) && ti <= Math.max(selection.from, selection.to);
                    return (
                      <button
                        key={ti}
                        type="button"
                        onClick={(e) => setSelection(e.shiftKey && selection?.sentence === si ? { ...selection, to: ti } : { sentence: si, from: ti, to: ti })}
                        className={`rounded px-0.5 transition ${selected ? "bg-violet-600 text-white" : isGoodBlank(token.text, lesson.language) ? "hover:bg-violet-100 dark:hover:bg-violet-950" : "text-muted-foreground hover:bg-muted"}`}
                      >
                        {token.text}
                      </button>
                    );
                  })}
                </p>
                <button type="button" onClick={() => add([makeSentenceQuestion(sentence, nextId(), "full-sentence")])} className="rounded-lg border px-2 py-1 text-xs hover:bg-accent">
                  + Gõ lại cả câu
                </button>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" disabled={!selection} onClick={createFromSelection} className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">
            <Plus className="mr-1 inline h-3.5 w-3.5" /> Tạo câu điền từ từ phần đã chọn
          </button>
          <button type="button" disabled={!lesson.transcript.trim()} onClick={() => add([makeSentenceQuestion(lesson.transcript.trim(), nextId(), "dictation")])} className="rounded-lg border px-3 py-1.5 text-xs hover:bg-accent disabled:opacity-40">
            + Chép chính tả cả bài
          </button>
          <span className="mx-1 h-5 w-px bg-border" />
          <select value={autoType} onChange={(e) => setAutoType(e.target.value as QuestionType)} className="rounded-lg border bg-background px-2 py-1.5 text-xs">
            {QUESTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {QUESTION_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!lesson.transcript.trim()}
            onClick={() => add(generateQuestions(lesson, autoType, Date.now() & 0xffff).map((q, i) => ({ ...q, id: nextId(i) })))}
            className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs hover:bg-accent disabled:opacity-40"
          >
            <Wand2 className="h-3.5 w-3.5" /> Tự sinh cho mọi câu
          </button>
          <button type="button" onClick={() => add([{ id: nextId(), type: "missing-word", text: "", sentence: BLANK, answer: "", acceptedAnswers: [], points: DEFAULT_POINTS["missing-word"] }])} className="rounded-lg border px-3 py-1.5 text-xs hover:bg-accent">
            + Câu trống
          </button>
        </div>
      </div>

      {questions.length === 0 && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Chưa có câu hỏi nào.</p>}
      <ol className="space-y-2">
        {questions.map((q, i) => {
          const qIssues = issuesFor(i);
          const expanded = open === q.id;
          const blank = q.type === "missing-word" || q.type === "missing-phrase";
          return (
            <li
              key={`${q.id}-${i}`}
              draggable
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null) move(dragIndex, i);
                setDragIndex(null);
              }}
              className={`rounded-xl border bg-background ${qIssues.length ? "border-red-300 dark:border-red-900" : ""} ${dragIndex === i ? "opacity-50" : ""}`}
            >
              <div className="flex items-center gap-2 p-2">
                <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground" aria-hidden />
                <span className="w-6 text-center text-xs font-semibold text-muted-foreground">{i + 1}</span>
                <button type="button" onClick={() => setOpen(expanded ? null : q.id)} className="min-w-0 flex-1 text-left">
                  <span className="mr-2 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">{QUESTION_TYPE_LABEL[q.type]}</span>
                  <span className="text-sm" lang={lesson.locale}>
                    {(blank ? q.sentence : q.text) || <i className="text-muted-foreground">(chưa có nội dung)</i>}
                  </span>
                  {blank && q.answer && <span className="ml-2 text-xs font-semibold text-emerald-600">→ {q.answer}</span>}
                  {qIssues.length > 0 && <span className="ml-2 text-xs text-red-600">{qIssues.length} lỗi</span>}
                </button>
                <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="Lên" className="rounded p-1 hover:bg-accent disabled:opacity-30">
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => move(i, i + 1)} disabled={i === questions.length - 1} aria-label="Xuống" className="rounded p-1 hover:bg-accent disabled:opacity-30">
                  <ChevronDown className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => onChange([...questions.slice(0, i + 1), { ...q, id: nextId() }, ...questions.slice(i + 1)])} aria-label="Nhân bản" className="rounded p-1 hover:bg-accent">
                  <Copy className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => onChange(questions.filter((_, k) => k !== i))} aria-label="Xoá" className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {expanded && (
                <div className="grid gap-3 border-t p-3 text-sm md:grid-cols-2">
                  <label className="grid gap-1">
                    Loại câu hỏi
                    <select
                      value={q.type}
                      onChange={(e) => {
                        const type = e.target.value as QuestionType;
                        const toBlank = type === "missing-word" || type === "missing-phrase";
                        update(i, toBlank ? { type, sentence: q.sentence ?? q.text.replace(q.answer, BLANK) } : { type, sentence: undefined, answer: q.text, acceptedAnswers: [q.text] });
                      }}
                      className={field}
                    >
                      {QUESTION_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {QUESTION_TYPE_LABEL[t]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1">
                    ID câu hỏi
                    <input value={q.id} onChange={(e) => update(i, { id: e.target.value })} className={field} />
                  </label>
                  <label className="grid gap-1 md:col-span-2">
                    Nội dung được đọc (câu / đoạn đầy đủ)
                    <textarea
                      value={q.text}
                      rows={2}
                      lang={lesson.locale}
                      onChange={(e) => update(i, blank ? { text: e.target.value, sentence: q.answer && e.target.value.includes(q.answer) ? e.target.value.replace(q.answer, BLANK) : q.sentence } : { text: e.target.value, answer: e.target.value, acceptedAnswers: [e.target.value, ...q.acceptedAnswers.filter((a) => a !== q.text)] })}
                      className={field}
                    />
                  </label>
                  {blank && (
                    <>
                      <label className="grid gap-1 md:col-span-2">
                        Câu hiển thị (chỗ trống là {BLANK})
                        <input value={q.sentence ?? ""} lang={lesson.locale} onChange={(e) => update(i, { sentence: e.target.value })} className={field} />
                      </label>
                      <label className="grid gap-1">
                        Đáp án chính
                        <input
                          value={q.answer}
                          lang={lesson.locale}
                          onChange={(e) => update(i, { answer: e.target.value, sentence: e.target.value && q.text.includes(e.target.value) ? q.text.replace(e.target.value, BLANK) : q.sentence })}
                          className={field}
                        />
                      </label>
                    </>
                  )}
                  <label className={`grid gap-1 ${blank ? "" : "md:col-span-2"}`}>
                    Các đáp án được chấp nhận (mỗi dòng một đáp án)
                    <textarea
                      rows={2}
                      lang={lesson.locale}
                      value={q.acceptedAnswers.join("\n")}
                      onChange={(e) => update(i, { acceptedAnswers: e.target.value.split("\n").map((a) => a.trim()).filter(Boolean) })}
                      className={field}
                    />
                    {lesson.language === "en" && contractionVariants(q.answer).length > 0 && (
                      <button type="button" onClick={() => update(i, { acceptedAnswers: [...new Set([...q.acceptedAnswers, ...contractionVariants(q.answer)])] })} className="justify-self-start text-xs text-violet-600 hover:underline">
                        + Thêm dạng viết tắt / đầy đủ: {contractionVariants(q.answer).join(" · ")}
                      </button>
                    )}
                  </label>
                  <label className="grid gap-1">
                    Gợi ý
                    <input value={q.hint ?? ""} onChange={(e) => update(i, { hint: e.target.value || undefined })} className={field} />
                  </label>
                  <label className="grid gap-1">
                    Giải thích (hiện sau khi trả lời)
                    <input value={q.explanation ?? ""} onChange={(e) => update(i, { explanation: e.target.value || undefined })} className={field} />
                  </label>
                  <label className="grid gap-1">
                    Bản dịch câu
                    <input value={q.translation ?? ""} onChange={(e) => update(i, { translation: e.target.value || undefined })} className={field} />
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="grid gap-1">
                      Điểm
                      <input type="number" min={0} max={1000} value={q.points} onChange={(e) => update(i, { points: Number(e.target.value) || 0 })} className={field} />
                    </label>
                    <label className="grid gap-1">
                      Audio từ (giây)
                      <input type="number" min={0} step={0.1} value={q.audioStart ?? ""} onChange={(e) => update(i, { audioStart: e.target.value === "" ? undefined : Number(e.target.value) })} className={field} />
                    </label>
                    <label className="grid gap-1">
                      đến (giây)
                      <input type="number" min={0} step={0.1} value={q.audioEnd ?? ""} onChange={(e) => update(i, { audioEnd: e.target.value === "" ? undefined : Number(e.target.value) })} className={field} />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-4 md:col-span-2">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" className="accent-violet-600" checked={!!q.caseSensitive} onChange={(e) => update(i, { caseSensitive: e.target.checked || undefined })} />
                      Phân biệt chữ hoa / thường
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" className="accent-violet-600" checked={!!q.strictPunctuation} onChange={(e) => update(i, { strictPunctuation: e.target.checked || undefined })} />
                      Bắt buộc đúng dấu câu
                    </label>
                    {NO_SPACE_LANGUAGES.has(lesson.language) && <span className="text-xs text-muted-foreground">Tiếng Nhật / Trung: dấu cách luôn được bỏ qua khi chấm.</span>}
                  </div>
                  {qIssues.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-red-600 md:col-span-2">
                      {qIssues.map((issue) => (
                        <li key={issue.path + issue.message}>
                          {issue.path.replace(`questions[${i}].`, "")}: {issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
