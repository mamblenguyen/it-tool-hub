"use client";
import { ONLINE_GAMES_ENABLED } from "@/core/features";

import { useEffect, useMemo, useState } from "react";
import { type PieceSymbol, type Square } from "chess.js";
import { Bot, Lightbulb, RotateCcw, Swords, Users } from "lucide-react";
import { CHESS_START_FEN, chooseChessAiMove, chessFrom, chessStatus, legalChessMoves, playChessMove } from "../chess/engine";
import { DIFFICULTIES, type Difficulty } from "../shared";
import styles from "./board-games.module.css";
import chessStyles from "./chess-board.module.css";
import polish from "./game-polish.module.css";
import menuPolish from "./menu-polish.module.css";

const SHAPE: Record<PieceSymbol, string> = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
type Mode = "menu" | "ai" | "local" | "online" | "training";

export function ChessGame({ onOnline }: { onOnline: () => void }) {
  const [mode, setMode] = useState<Mode>("menu"); const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [fen, setFen] = useState(CHESS_START_FEN); const [history, setHistory] = useState<string[]>([CHESS_START_FEN]); const [moves, setMoves] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null); const [hint, setHint] = useState<string | null>(null);
  const game = useMemo(() => chessFrom(fen), [fen]); const status = chessStatus(game); const legal = selected ? legalChessMoves(fen, selected) : [];
  const thinking = mode === "ai" && game.turn() === "b" && !status.over;
  const reset = (nextMode = mode) => { setFen(CHESS_START_FEN); setHistory([CHESS_START_FEN]); setMoves([]); setSelected(null); setHint(null); setMode(nextMode); };
  const commit = (from: string, to: string, promotion = "q") => { const result = playChessMove(fen, { from, to, promotion }); if (!result) return false; setFen(result.fen); setHistory((items) => [...items, result.fen]); setMoves((items) => [...items, result.move]); setSelected(null); setHint(null); return true; };
  const click = (square: string) => {
    if (status.over || (mode === "ai" && game.turn() === "b")) return;
    const piece = game.get(square as Square); if (selected && legal.some((move) => move.to === square)) {
      const promotions = legal.filter((move) => move.to === square && move.promotion);
      let promotion = "q";
      if (promotions.length) { const choice = window.prompt("Phong cấp: q (Hậu), r (Xe), b (Tượng), n (Mã)", "q")?.toLowerCase(); if (!choice || !["q", "r", "b", "n"].includes(choice)) return; promotion = choice; }
      commit(selected, square, promotion); return;
    }
    setSelected(piece?.color === game.turn() ? square : null);
  };
  useEffect(() => {
    if (mode !== "ai" || game.turn() !== "b" || status.over) return;
    const timer = window.setTimeout(() => { const move = chooseChessAiMove(fen, difficulty); commit(move.from, move.to, move.promotion); }, 350);
    return () => window.clearTimeout(timer);
    // commit intentionally follows the current FEN snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty, fen, game, mode, status.over]);
  const undo = () => { const count = mode === "ai" ? 2 : 1; if (history.length <= 1) return; const next = history.slice(0, Math.max(1, history.length - count)); setHistory(next); setFen(next.at(-1)!); setMoves((items) => items.slice(0, Math.max(0, items.length - count))); };
  const showHint = () => { if (!status.over) { const move = chooseChessAiMove(fen, "medium"); setHint(`${move.from} → ${move.to}`); } };

  if (mode === "menu") return <GameMenu title="INTERNATIONAL CHESS" subtitle="Cờ vua quốc tế · Luật chuẩn chess.js" difficulty={difficulty} setDifficulty={setDifficulty} onMode={(value) => value === "online" ? onOnline() : reset(value)} />;
  if (mode === "training") return <Training title="HỌC CỜ VUA" onBack={() => setMode("menu")} items={["Vua: đi một ô, không được vào ô bị chiếu.", "Hậu: đi ngang, dọc và chéo không giới hạn.", "Xe: đi ngang/dọc; Tượng: đi chéo; Mã: đi hình chữ L.", "Tốt: tiến thẳng, ăn chéo; hỗ trợ nhập thành, en passant và phong cấp.", "Mục tiêu: chiếu bí vua đối phương; stalemate và các luật hòa được engine tự nhận diện."]} />;
  const board = game.board();
  return <GameShell title="CỜ VUA" subtitle={status.over ? `${status.reason}${status.winner ? ` · ${status.winner} thắng` : " · hòa"}` : `${game.turn() === "w" ? "Trắng" : "Đen"} đến lượt${game.inCheck() ? " · CHIẾU" : ""}`} onBack={() => setMode("menu")}>
    {game.inCheck() && !status.over && <div className={polish.alert}>CHIẾU VUA — {game.turn() === "w" ? "TRẮNG" : "ĐEN"} PHẢI HÓA GIẢI</div>}
    <div className={styles.playLayout}>
      <div className={`${styles.chessBoard} ${chessStyles.board} ${polish.board}`}>
        {board.flatMap((row, y) => row.map((piece, x) => {
          const square = `${"abcdefgh"[x]}${8 - y}`; const target = legal.some((move) => move.to === square); const checkedKing = game.inCheck() && piece?.type === "k" && piece.color === game.turn();
          return <button key={square} onClick={() => click(square)} className={`${chessStyles.cell} ${(x + y) % 2 ? styles.darkSquare : styles.lightSquare} ${selected === square ? styles.selected : ""} ${target ? styles.legal : ""} ${checkedKing ? polish.checked : ""}`}>
            {piece && <span className={`${chessStyles.piece} ${piece.color === "w" ? chessStyles.white : chessStyles.black}`}>{SHAPE[piece.type]}</span>}
            <small>{x === 0 ? 8 - y : ""}{y === 7 ? "abcdefgh"[x] : ""}</small>
          </button>;
        }))}
      </div>
      <aside className={styles.gamePanel}><p>{thinking ? "AI đang suy nghĩ..." : hint ? `Gợi ý: ${hint}` : "Chọn quân để xem nước hợp lệ"}</p><div className={styles.actions}><button onClick={undo}><RotateCcw /> Undo</button><button onClick={() => reset()}><Swords /> Ván mới</button><button onClick={showHint}><Lightbulb /> Gợi ý</button></div><h3>LỊCH SỬ NƯỚC ĐI</h3><ol>{moves.map((move, index) => <li key={`${move}-${index}`}>{index + 1}. {move}</li>)}</ol></aside>
    </div>
  </GameShell>;
}

function GameMenu({ title, subtitle, difficulty, setDifficulty, onMode }: { title: string; subtitle: string; difficulty: Difficulty; setDifficulty: (value: Difficulty) => void; onMode: (mode: Mode) => void }) {
  return <main className={`${styles.landing} ${polish.landing} ${menuPolish.menu}`}><p>STRATEGY GAME STUDIO</p><h1>{title}</h1><h2>{subtitle}</h2><label>Độ khó AI <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty)}>{DIFFICULTIES.map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}</select></label><div className={styles.modeCards}><button onClick={() => onMode("ai")}><Bot /><b>ĐẤU VỚI MÁY</b><span>5 cấp độ AI</span></button><button onClick={() => onMode("local")}><Users /><b>HAI NGƯỜI CÙNG MÁY</b><span>Luân phiên trên một bàn</span></button>{ONLINE_GAMES_ENABLED && <button onClick={() => onMode("online")}><Swords /><b>MULTIPLAYER</b><span>Phòng riêng realtime</span></button>}<button onClick={() => onMode("training")}><Lightbulb /><b>LUYỆN TẬP</b><span>Luật và cách đi quân</span></button></div></main>;
}
export function GameShell({ title, subtitle, onBack, children }: { title: string; subtitle: string; onBack: () => void; children: React.ReactNode }) { return <main className={`${styles.gameShell} ${polish.shell}`}><header><div><p>LIVE MATCH</p><h1>{title}</h1><span>{subtitle}</span></div><button onClick={onBack}>VỀ MENU</button></header>{children}</main>; }
export function Training({ title, items, onBack }: { title: string; items: string[]; onBack: () => void }) { return <main className={styles.training}><p>TRAINING ACADEMY</p><h1>{title}</h1><div>{items.map((item, index) => <article key={item}><b>{String(index + 1).padStart(2, "0")}</b><p>{item}</p></article>)}</div><button onClick={onBack}>HOÀN THÀNH</button></main>; }

