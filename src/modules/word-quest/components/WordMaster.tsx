"use client";

// Mini game Word Master: 90 giây ghép càng nhiều từ càng tốt. Dùng lại Word Engine (bảng, chọn ô, kiểm tra từ, thay ô).
import { useEffect, useRef, useState } from "react";
import { audio } from "../audio/audio-manager";
import type { WordChecker } from "../engine/dictionary";
import { WORD_MASTER_SECONDS, wordMasterScore } from "../engine/modes";
import { createRng } from "../engine/rng";
import { checkSelection, createBoard, replaceTiles, scrambleBoard, toggleTile } from "../engine/word-engine";
import type { StringKey } from "../i18n";
import { cx, GameButton, Parchment, ScreenHeader } from "./ui";
import css from "./word-quest.module.css";

const BIAS = { vowelBias: 0.1, rareBias: 0 };

export function WordMaster({ dict, t, best, seed, onFinish, onBack }: { dict: WordChecker; t: (k: StringKey) => string; best: number; seed: string; onFinish: (score: number, words: string[]) => void; onBack: () => void }) {
  // seed do màn hình cha tạo khi bấm Bắt đầu; bộ sinh số ngẫu nhiên chỉ dùng trong các thao tác của người chơi
  const [rng] = useState(() => createRng(`${seed}-play`));
  const [board, setBoard] = useState(() => createBoard(createRng(seed), BIAS, dict));
  const [selection, setSelection] = useState<string[]>([]);
  const [found, setFound] = useState<{ word: string; score: number }[]>([]);
  const [left, setLeft] = useState(WORD_MASTER_SECONDS);
  const [message, setMessage] = useState<string | null>(null);
  const done = left <= 0;
  const reported = useRef(false);
  const score = found.reduce((s, f) => s + f.score, 0);

  useEffect(() => {
    if (done) return;
    const timer = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [done]);

  // hết giờ: báo kết quả đúng một lần
  useEffect(() => {
    if (!done || reported.current) return;
    reported.current = true;
    audio.play("victory");
    onFinish(score, found.map((f) => f.word));
  }, [done, score, found, onFinish]);

  const submit = () => {
    if (done) return;
    const r = checkSelection(board, selection, dict);
    if (!r.ok) {
      audio.play("invalid");
      setMessage(r.reason === "tooShort" ? "Từ phải có ít nhất 3 chữ." : `"${r.word.toUpperCase()}" không có trong từ điển.`);
      return;
    }
    if (found.some((f) => f.word === r.word)) {
      audio.play("invalid");
      setMessage(`Đã tính "${r.word.toUpperCase()}" rồi.`);
      return;
    }
    const gained = wordMasterScore(r.tiles);
    audio.play("attack");
    setFound((f) => [{ word: r.word, score: gained }, ...f]);
    setBoard((b) => replaceTiles(rng, b, selection, BIAS));
    setSelection([]);
    setMessage(`+${gained} điểm`);
  };

  return (
    <div>
      <ScreenHeader title="Word Master" subtitle={`Kỷ lục: ${best} · mỗi từ chỉ tính một lần`} onBack={onBack} backLabel={t("back")} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_1fr]">
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-2xl bg-black/50 px-4 py-2 text-[#fff3d6]">
            <span className={cx("font-serif text-3xl font-black", left <= 10 && "text-red-400")}>{left}s</span>
            <span className="text-2xl font-black text-amber-300">{score} điểm</span>
          </div>
          <div className="min-h-12 rounded-2xl border-2 border-[#b08a4a] bg-[#2b1d12]/80 px-3 py-2 text-center font-serif text-3xl font-black tracking-[0.15em] text-[#ffe9a8]">
            {selection.map((id) => board.find((x) => x.id === id)?.letter.toUpperCase()).join("") || <span className="text-sm font-normal tracking-normal text-[#f2e3c2]/70">{t("selectLetters")}</span>}
          </div>
          {message && <p className="rounded-xl bg-black/50 px-3 py-1 text-center text-sm font-bold text-amber-200">{message}</p>}
          <div className="grid grid-cols-4 gap-2 rounded-2xl bg-[#3b2a14]/80 p-2.5">
            {board.map((tile) => {
              const order = selection.indexOf(tile.id);
              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={done}
                  onClick={() => {
                    const r = toggleTile(board, selection, tile.id);
                    if (r.ok) {
                      audio.play(r.selection.length > selection.length ? "select" : "deselect");
                      setSelection(r.selection);
                    }
                  }}
                  className={cx(css.tile, tile.tier === "silver" && css.tileSilver, tile.tier === "gold" && css.tileGold, tile.tier === "special" && css.tileSpecial, "relative grid aspect-square place-items-center rounded-xl border-2 border-[#8a6a3a] font-serif text-3xl font-black text-[#3b2a14]", order >= 0 && "translate-y-1 opacity-40")}
                >
                  {tile.letter === "qu" ? "Qu" : tile.letter.toUpperCase()}
                  {order >= 0 && <span className="absolute -left-2 -top-2 grid h-5 w-5 place-items-center rounded-full bg-[#7a4fd1] text-[10px] text-white">{order + 1}</span>}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <GameButton tone="gold" disabled={done || !selection.length} onClick={submit}>
              Ghi từ
            </GameButton>
            <GameButton tone="ghost" disabled={done || !selection.length} onClick={() => setSelection([])}>
              {t("clear")}
            </GameButton>
            <GameButton tone="ghost" disabled={done} onClick={() => { audio.play("scramble"); setSelection([]); setBoard((b) => scrambleBoard(rng, b, BIAS, dict)); }}>
              {t("scramble")}
            </GameButton>
          </div>
        </div>
        <Parchment>
          <h3 className="font-serif text-lg font-black">Từ đã tìm ({found.length})</h3>
          {done && (
            <div className="my-2 rounded-xl bg-[#4f2f9a] p-3 text-center text-white">
              <p className="font-serif text-2xl font-black">Hết giờ! {score} điểm</p>
              <p className="text-sm">{score > best ? "Kỷ lục mới!" : `Kỷ lục: ${best}`}</p>
            </div>
          )}
          <ul className="mt-2 grid grid-cols-2 gap-1 text-sm sm:grid-cols-3">
            {found.map((f) => (
              <li key={f.word} className="rounded-md bg-white/60 px-2 py-0.5">
                <b className="uppercase">{f.word}</b> <span className="text-xs opacity-75">+{f.score}</span>
              </li>
            ))}
          </ul>
        </Parchment>
      </div>
    </div>
  );
}
