/* eslint-disable react-hooks/purity -- đồng hồ ván đấu tính theo Date.now() mỗi giây (state `tick` buộc vẽ lại) */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { chessFrom, chessStatus, legalChessMoves } from "../chess/engine";
import { legalXiangqiMoves, xiangqiStatus, type XState } from "../xiangqi/engine";
import { subscribeBoardGame } from "../multiplayer/realtime-client";
import { GameShell } from "./ChessGame";
import { ChatPanel, type ChatMessage } from "./ChatPanel";
import styles from "./board-games.module.css";
import chessStyles from "./chess-board.module.css";
import polish from "./game-polish.module.css";
import online from "./online.module.css";

type Kind = "CHESS" | "XIANGQI";
type Player = { id: string; name: string };
type Match = {
  id: string; kind: Kind; roomCode: string; realtimeTopic: string; status: "WAITING" | "ACTIVE" | "FINISHED"; side: "host" | "guest";
  host: Player; guest: Player | null; state: unknown; moves: { by: string; notation: string; at: string }[]; messages?: ChatMessage[];
  turnUserId: string | null; winnerId: string | null; result: string | null; hostTimeMs: number; guestTimeMs: number; lastMoveAt: string | null;
};

const CG = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" } as const;
const XG = {
  red: { general: "帥", advisor: "仕", elephant: "相", horse: "傌", rook: "俥", cannon: "炮", pawn: "兵" },
  black: { general: "將", advisor: "士", elephant: "象", horse: "馬", rook: "車", cannon: "砲", pawn: "卒" },
} as const;
/** lý do kết thúc (engine cờ vua / cờ tướng + máy chủ) → tiếng Việt */
const RESULT: Record<string, string> = {
  checkmate: "Chiếu hết", stalemate: "Hết nước đi (hòa)", "no-legal-moves": "Hết nước đi", resign: "Đầu hàng", timeout: "Hết giờ", draw: "Hòa",
  "threefold-repetition": "Lặp lại 3 lần (hòa)", "insufficient-material": "Không đủ quân chiếu hết (hòa)", "fifty-move-or-draw": "Luật 50 nước (hòa)",
};

async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Không thể kết nối máy chủ");
  return data as { match: Match };
}
const post = (url: string, body?: object) => request(url, { method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const fmt = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export function OnlineGame({ kind, userId, onBack }: { kind: Kind; userId: string; onBack: () => void }) {
  const [match, setMatch] = useState<Match | null>(null);
  const [room, setRoom] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [, tick] = useState(0);

  const load = useCallback(async (id: string) => {
    try { setMatch((await request(`/api/board-games/matches/${id}`, { cache: "no-store" })).match); }
    catch (e) { setError(message(e, "Lỗi kết nối")); }
  }, []);

  const matchId = match?.id, topic = match?.realtimeTopic;
  useEffect(() => {
    if (!matchId || !topic) return;
    // Realtime (Supabase, nếu có cấu hình) báo ngay; hỏi lại máy chủ mỗi 4 giây để không phụ thuộc realtime.
    const stop = subscribeBoardGame(topic, () => void load(matchId));
    const poll = window.setInterval(() => { if (!document.hidden) void load(matchId); }, 4000);
    return () => { stop(); window.clearInterval(poll); };
  }, [load, matchId, topic]);
  useEffect(() => {
    const timer = window.setInterval(() => tick((v) => v + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const act = async (action: "create" | "join") => {
    setBusy(true); setError("");
    try { setMatch((await post("/api/board-games/matches", { action, kind, code: room })).match); }
    catch (e) { setError(message(e, "Lỗi")); }
    finally { setBusy(false); }
  };
  const send = async (move: object) => {
    if (!match || busy) return;
    setBusy(true); setError("");
    try { setMatch((await post(`/api/board-games/matches/${match.id}/move`, move)).match); setSelected(null); }
    catch (e) { setError(message(e, "Lỗi")); }
    finally { setBusy(false); }
  };
  const chat = async (text: string, messageKind: "text" | "sticker") => {
    if (!match) return;
    try { setMatch((await post(`/api/board-games/matches/${match.id}/messages`, { text, kind: messageKind })).match); }
    catch (e) { setError(message(e, "Không thể gửi tin nhắn")); }
  };
  const resign = async () => {
    if (!match || !confirm("Bạn chắc chắn muốn đầu hàng?")) return;
    try { setMatch((await post(`/api/board-games/matches/${match.id}/resign`)).match); }
    catch (e) { setError(message(e, "Không thể đầu hàng")); }
  };
  const copyCode = async () => {
    if (!match) return;
    try { await navigator.clipboard.writeText(match.roomCode); setCopied(true); window.setTimeout(() => setCopied(false), 1500); }
    catch { setError("Trình duyệt không cho sao chép — hãy đọc mã phòng cho đối thủ."); }
  };

  if (!match) {
    return (
      <main className={online.lobby}>
        <p className={online.eyebrow}>REALTIME STRATEGY ARENA</p>
        <h1>{kind === "CHESS" ? "CHESS ONLINE" : "XIANGQI ONLINE"}</h1>
        <p>Thách đấu bạn bè trong phòng riêng, đồng bộ nước đi và chat theo thời gian thực.</p>
        <div className={online.roomBox}>
          <section className={online.card}>
            <div>
              <b>Tạo bàn đấu mới</b>
              <p>Nhận mã phòng riêng để gửi cho đối thủ. Bạn cầm quân {kind === "CHESS" ? "Trắng" : "Đỏ"} và đi trước.</p>
            </div>
            <button type="button" className={`${online.btn} ${online.create}`} disabled={busy} onClick={() => void act("create")}>
              {busy ? "ĐANG TẠO..." : "TẠO PHÒNG"}
            </button>
          </section>
          <section className={online.card}>
            <div>
              <b>Tham gia bàn đấu</b>
              <p>Nhập mã gồm 6 ký tự mà đối thủ đã gửi.</p>
            </div>
            <form className={online.joinRow} onSubmit={(e) => { e.preventDefault(); if (room.length === 6) void act("join"); }}>
              <input aria-label="Mã phòng" maxLength={6} autoComplete="off" spellCheck={false} value={room} onChange={(e) => setRoom(e.target.value.replace(/[^a-z0-9]/gi, "").toUpperCase())} placeholder="ABC123" />
              <button type="submit" disabled={busy || room.length !== 6}>VÀO PHÒNG</button>
            </form>
          </section>
        </div>
        {error && <p className={online.error} role="alert">{error}</p>}
        <button type="button" className={online.back} onClick={onBack}>← VỀ MENU GAME</button>
      </main>
    );
  }

  const mine = match.turnUserId === userId;
  const flipped = match.side === "guest"; // khách cầm Đen → quân của mình ở dưới
  const elapsed = match.lastMoveAt && match.status === "ACTIVE" ? Date.now() - new Date(match.lastMoveAt).getTime() : 0;
  const clock = (side: "host" | "guest") => {
    const player = side === "host" ? match.host : match.guest;
    return Math.max(0, (side === "host" ? match.hostTimeMs : match.guestTimeMs) - (player && match.turnUserId === player.id ? elapsed : 0));
  };
  const colors = kind === "CHESS" ? { host: "TRẮNG", guest: "ĐEN" } : { host: "ĐỎ", guest: "ĐEN" };
  const result = match.result ? RESULT[match.result] ?? match.result : "";
  const subtitle = match.status === "WAITING" ? `Đang chờ đối thủ · Mã phòng ${match.roomCode}`
    : match.status === "FINISHED" ? `${match.winnerId === userId ? "BẠN THẮNG" : match.winnerId ? "BẠN THUA" : "HÒA"}${result ? ` · ${result}` : ""}`
    : mine ? `LƯỢT CỦA BẠN · bạn cầm quân ${colors[match.side]}` : `LƯỢT ĐỐI THỦ · bạn cầm quân ${colors[match.side]}`;
  const checked = match.status === "ACTIVE" && (kind === "CHESS" ? chessStatus(chessFrom((match.state as { fen: string }).fen)).reason === "check" : xiangqiStatus(match.state as XState).reason === "check");
  const seat = (side: "host" | "guest") => {
    const player = side === "host" ? match.host : match.guest;
    const turn = !!player && match.status === "ACTIVE" && match.turnUserId === player.id;
    return (
      <div className={`${online.player} ${turn ? online.playerTurn : ""}`}>
        <small>{colors[side]}{player?.id === userId ? " · BẠN" : ""}</small>
        <span>{player?.name ?? "Đang chờ..."}</span>
        <b>{fmt(clock(side))}</b>
      </div>
    );
  };

  return (
    <GameShell title={kind === "CHESS" ? "CỜ VUA ONLINE" : "CỜ TƯỚNG ONLINE"} subtitle={subtitle} onBack={onBack}>
      {checked && <div className={polish.alert}>{kind === "CHESS" ? "CHIẾU VUA" : "CHIẾU TƯỚNG"} — NGƯỜI ĐANG ĐẾN LƯỢT PHẢI HÓA GIẢI</div>}
      <div className={online.onlineMeta}>
        {seat(flipped ? "guest" : "host")}
        <div className={online.code}>
          <code>{match.roomCode}</code>
          <button type="button" className={online.copy} onClick={() => void copyCode()}>{copied ? "ĐÃ CHÉP ✓" : "SAO CHÉP"}</button>
        </div>
        {seat(flipped ? "host" : "guest")}
      </div>
      {match.status === "WAITING" && <p className={online.waiting}>Gửi mã <b>{match.roomCode}</b> cho đối thủ. Ván đấu bắt đầu ngay khi họ vào phòng.</p>}
      <div className={styles.playLayout}>
        {kind === "CHESS"
          ? <OnlineChess match={match} flipped={flipped} mine={mine && !busy} selected={selected} setSelected={setSelected} send={send} />
          : <OnlineXiangqi match={match} flipped={flipped} mine={mine && !busy} selected={selected} setSelected={setSelected} send={send} />}
        <ChatPanel messages={match.messages ?? []} userId={userId} disabled={!match.guest} onSend={chat} footer={match.status === "ACTIVE" ? <button type="button" onClick={() => void resign()}>ĐẦU HÀNG</button> : undefined} />
      </div>
      {error && <p className={online.error} role="alert">{error}</p>}
    </GameShell>
  );
}

type BoardProps = { match: Match; flipped: boolean; mine: boolean; selected: string | null; setSelected: (v: string | null) => void; send: (m: object) => void };

function OnlineChess({ match, flipped, mine, selected, setSelected, send }: BoardProps) {
  const game = useMemo(() => chessFrom((match.state as { fen: string }).fen), [match.state]);
  const legal = selected ? legalChessMoves(game.fen(), selected) : [];
  const cells = game.board().flatMap((row, y) => row.map((piece, x) => ({ piece, x, y, sq: `${"abcdefgh"[x]}${8 - y}` })));
  if (flipped) cells.reverse();
  const click = (sq: string, color: string | undefined) => {
    if (!mine) return;
    const moves = legal.filter((m) => m.to === sq);
    if (selected && moves.length) {
      let promotion = "q";
      if (moves.some((m) => m.promotion)) {
        const choice = window.prompt("Phong cấp: q (Hậu), r (Xe), b (Tượng), n (Mã)", "q")?.toLowerCase();
        if (!choice || !["q", "r", "b", "n"].includes(choice)) return;
        promotion = choice;
      }
      void send({ from: selected, to: sq, promotion });
      return;
    }
    setSelected(color === game.turn() ? sq : null);
  };
  return (
    <div className={`${styles.chessBoard} ${chessStyles.board} ${polish.board}`}>
      {cells.map(({ piece, x, y, sq }) => {
        const target = legal.some((m) => m.to === sq);
        const checkedKing = game.inCheck() && piece?.type === "k" && piece.color === game.turn();
        return (
          <button key={sq} type="button" aria-label={sq} className={`${chessStyles.cell} ${(x + y) % 2 ? styles.darkSquare : styles.lightSquare} ${selected === sq ? styles.selected : ""} ${target ? styles.legal : ""} ${checkedKing ? polish.checked : ""}`} onClick={() => click(sq, piece?.color)}>
            {piece && <span className={`${chessStyles.piece} ${piece.color === "w" ? chessStyles.white : chessStyles.black}`}>{CG[piece.type]}</span>}
          </button>
        );
      })}
    </div>
  );
}

function OnlineXiangqi({ match, flipped, mine, selected, setSelected, send }: BoardProps) {
  const state = match.state as XState;
  const legal = selected ? legalXiangqiMoves(state, selected) : [];
  const checked = xiangqiStatus(state).reason === "check";
  const cells = Array.from({ length: 90 }, (_, i) => ({ x: i % 9, y: Math.floor(i / 9) }));
  if (flipped) cells.reverse();
  return (
    <div className={`${styles.xiangqiBoard} ${polish.board}`}>
      {cells.map(({ x, y }) => {
        const piece = state.pieces.find((p) => p.x === x && p.y === y);
        const target = legal.find((m) => m.to.x === x && m.to.y === y);
        const checkedGeneral = checked && piece?.type === "general" && piece.color === state.turn;
        return (
          <button key={`${x}:${y}`} type="button" className={`${selected === piece?.id ? styles.selected : ""} ${target ? styles.legal : ""} ${checkedGeneral ? polish.checked : ""}`} onClick={() => {
            if (!mine) return;
            if (selected && target) { void send(target); return; }
            setSelected(piece?.color === state.turn ? piece.id : null);
          }}>
            <i />
            {piece && <span className={piece.color === "red" ? styles.redPiece : styles.blackPiece}>{XG[piece.color][piece.type]}</span>}
          </button>
        );
      })}
    </div>
  );
}
