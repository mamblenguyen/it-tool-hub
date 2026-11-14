"use client";

// Thông tin một từ cho chế độ học: nghĩa tiếng Việt, loại từ, phiên âm, nghĩa tiếng Anh, câu ví dụ (có bản dịch nếu có).
import { exampleOf, POS_LABEL, topicOf, vietnameseSenses, type WordEntry } from "../learning";
import { cx } from "./ui";

export function WordInfo({ word, entry, loaded, compact = false, className }: { word: string; entry: WordEntry | undefined; loaded: boolean; compact?: boolean; className?: string }) {
  if (!loaded) return <p className={cx("text-xs opacity-70", className)}>Đang tra nghĩa…</p>;
  if (!entry) return <p className={cx("text-xs opacity-80", className)}>Chưa có nghĩa trong từ điển offline.</p>;
  const vi = vietnameseSenses(entry);
  const en = entry.en[0];
  const example = exampleOf(entry);
  const senses = compact ? vi.slice(0, 1) : vi.slice(0, 3);
  return (
    <div className={cx("space-y-1 text-sm", className)}>
      {entry.ipa && <p className="text-xs opacity-70">{entry.ipa}</p>}
      {senses.length > 0 ? (
        <ul className="space-y-0.5">
          {senses.map((s, i) => (
            <li key={i}>
              <span className="mr-1 rounded bg-[#4f2f9a]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#4f2f9a]">{s.pos}</span>
              <b>{s.meanings.slice(0, compact ? 2 : 3).join("; ")}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs opacity-80">Chưa có nghĩa tiếng Việt cho từ này.</p>
      )}
      {en && (
        <p className="text-xs opacity-80">
          <span className="font-semibold">EN</span> ({POS_LABEL[en.pos]}
          {topicOf(entry) ? ` · ${topicOf(entry)}` : ""}): {en.gloss}
        </p>
      )}
      {example ? (
        <p className="rounded-md border-l-4 border-[#d49b1f] bg-white/50 px-2 py-1 text-xs">
          <span className="italic">“{highlight(example.en, word)}”</span>
          {example.vi && <span className="block opacity-80">→ {example.vi}</span>}
        </p>
      ) : (
        !compact && <p className="text-xs opacity-60">Chưa có câu ví dụ.</p>
      )}
    </div>
  );
}

/** In đậm từ đang học trong câu ví dụ (không phân biệt hoa thường, cả dạng biến thể bắt đầu bằng từ đó). */
function highlight(sentence: string, word: string) {
  const re = new RegExp(`(\\b${word.replace(/[^a-z]/gi, "")}\\w*)`, "i");
  const parts = sentence.split(re);
  return parts.map((p, i) => (i % 2 === 1 ? <b key={i}>{p}</b> : p));
}

export const DICTIONARY_CREDIT = "Nghĩa tiếng Việt, phiên âm và ví dụ: Wiktionary tiếng Việt (CC BY-SA 4.0). Nghĩa tiếng Anh: Princeton WordNet 3.0. Dữ liệu offline, không dịch máy.";
