"use client";
import { ONLINE_GAMES_ENABLED } from "@/core/features";

import { useEffect, useMemo, useState } from "react";
import { Bot, Lightbulb, RotateCcw, Swords, Users } from "lucide-react";
import { chooseXiangqiAiMove, createXiangqiState, legalXiangqiMoves, playXiangqiMove, xiangqiStatus, type XState } from "../xiangqi/engine";
import { DIFFICULTIES, type Coord, type Difficulty } from "../shared";
import { GameShell, Training } from "./ChessGame";
import styles from "./board-games.module.css";
import polish from "./game-polish.module.css";
import menuPolish from "./menu-polish.module.css";

const NAME = { red: { general: "帥", advisor: "仕", elephant: "相", horse: "傌", rook: "俥", cannon: "炮", pawn: "兵" }, black: { general: "將", advisor: "士", elephant: "象", horse: "馬", rook: "車", cannon: "砲", pawn: "卒" } } as const;
type Mode = "menu" | "ai" | "local" | "training";

export function XiangqiGame({ onOnline }: { onOnline: () => void }) {
  const [mode, setMode] = useState<Mode>("menu"); const [difficulty, setDifficulty] = useState<Difficulty>("medium"); const [state, setState] = useState<XState>(createXiangqiState);
  const [history, setHistory] = useState<XState[]>([]); const [moveLog, setMoveLog] = useState<string[]>([]); const [selected, setSelected] = useState<string | null>(null); const [hint, setHint] = useState<string | null>(null);
  const legal = useMemo(() => selected ? legalXiangqiMoves(state, selected) : [], [selected, state]); const status = xiangqiStatus(state);
  const thinking = mode === "ai" && state.turn === "black" && !status.over;
  const reset = (nextMode = mode) => { setState(createXiangqiState()); setHistory([]); setMoveLog([]); setSelected(null); setMode(nextMode); };
  const commit = (pieceId: string, to: Coord) => { const result = playXiangqiMove(state, { pieceId, from: { x: 0, y: 0 }, to }); if (!result) return false; setHistory((items) => [...items, state]); setState(result.state); setMoveLog((items) => [...items, `${result.move.pieceId}: ${result.move.from.x},${result.move.from.y} → ${to.x},${to.y}`]); setSelected(null); setHint(null); return true; };
  const click = (coord: Coord) => { if (status.over || thinking || (mode === "ai" && state.turn === "black")) return; const piece = state.pieces.find((item) => item.x === coord.x && item.y === coord.y); if (selected && legal.some((move) => move.to.x === coord.x && move.to.y === coord.y)) { commit(selected, coord); return; } setSelected(piece?.color === state.turn ? piece.id : null); };
  useEffect(() => { if (mode !== "ai" || state.turn !== "black" || status.over) return; const timer = window.setTimeout(() => { const move = chooseXiangqiAiMove(state, difficulty); commit(move.pieceId, move.to); }, 350); return () => window.clearTimeout(timer); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [difficulty, mode, state, status.over]);
  const undo = () => { const count = mode === "ai" ? 2 : 1; if (!history.length) return; const index = Math.max(0, history.length - count); setState(history[index]); setHistory((items) => items.slice(0, index)); setMoveLog((items) => items.slice(0, Math.max(0, items.length - count))); };
  if (mode === "menu") return <main className={`${styles.landing} ${styles.xiangqiLanding} ${menuPolish.menu}`}><p>STRATEGY GAME STUDIO</p><h1>CHINESE CHESS</h1><h2>Cờ Tướng · 楚河漢界</h2><label>Độ khó AI <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty)}>{DIFFICULTIES.map((value) => <option key={value}>{value}</option>)}</select></label><div className={styles.modeCards}><button onClick={() => reset("ai")}><Bot /><b>ĐẤU VỚI MÁY</b><span>5 cấp độ AI</span></button><button onClick={() => reset("local")}><Users /><b>HAI NGƯỜI CÙNG MÁY</b><span>Đỏ đi trước</span></button>{ONLINE_GAMES_ENABLED && <button onClick={onOnline}><Swords /><b>MULTIPLAYER</b><span>Phòng realtime</span></button>}<button onClick={() => setMode("training")}><Lightbulb /><b>LUYỆN TẬP</b><span>Học luật từng quân</span></button></div></main>;
  if (mode === "training") return <Training title="HỌC CỜ TƯỚNG" onBack={() => setMode("menu")} items={["Tướng đi một giao điểm trong cung; hai Tướng không được nhìn thẳng nhau.", "Sĩ đi chéo trong cung. Tượng đi chéo hai điểm, không qua sông và bị chặn mắt tượng.", "Mã đi hình chữ L nhưng có thể bị chặn chân. Xe đi ngang/dọc không giới hạn.", "Pháo đi như Xe; khi ăn phải có đúng một quân làm ngòi.", "Tốt chỉ tiến; sau khi qua sông được đi ngang nhưng không bao giờ đi lùi."]} />;
  return <GameShell title="CỜ TƯỚNG" subtitle={status.over ? `${status.reason}${status.winner ? ` · ${status.winner} thắng` : ""}` : `${state.turn === "red" ? "Đỏ" : "Đen"} đến lượt${status.reason === "check" ? " · CHIẾU" : ""}`} onBack={() => setMode("menu")}>
    {status.reason === "check" && <div className={polish.alert}>CHIẾU TƯỚNG — {state.turn === "red" ? "ĐỎ" : "ĐEN"} PHẢI HÓA GIẢI</div>}
    <div className={styles.playLayout}><div className={`${styles.xiangqiBoard} ${polish.board}`}>{Array.from({ length: 90 }, (_, index) => { const x = index % 9, y = Math.floor(index / 9); const piece = state.pieces.find((item) => item.x === x && item.y === y); const target = legal.some((move) => move.to.x === x && move.to.y === y); const checkedGeneral = status.reason === "check" && piece?.type === "general" && piece.color === state.turn; return <button key={`${x}:${y}`} onClick={() => click({ x, y })} className={`${selected === piece?.id ? styles.selected : ""} ${target ? styles.legal : ""} ${checkedGeneral ? polish.checked : ""}`}><i />{piece && <span className={piece.color === "red" ? styles.redPiece : styles.blackPiece}>{NAME[piece.color][piece.type]}</span>}{y === 4 && x === 2 && <em>楚 河</em>}{y === 4 && x === 6 && <em>漢 界</em>}</button>; })}</div><aside className={`${styles.gamePanel} ${polish.panel}`}><p>{thinking ? "AI đang suy nghĩ..." : hint ? `Gợi ý: ${hint}` : "Chọn quân để xem nước hợp lệ"}</p><div className={styles.actions}><button onClick={undo}><RotateCcw /> Undo</button><button onClick={() => reset()}><Swords /> Ván mới</button><button onClick={() => { const move = chooseXiangqiAiMove(state, "medium"); setHint(`${move.from.x},${move.from.y} → ${move.to.x},${move.to.y}`); }}><Lightbulb /> Gợi ý</button></div><h3>LỊCH SỬ</h3><ol>{moveLog.map((move, index) => <li key={`${move}-${index}`}>{index + 1}. {move}</li>)}</ol></aside></div>
  </GameShell>;
}

