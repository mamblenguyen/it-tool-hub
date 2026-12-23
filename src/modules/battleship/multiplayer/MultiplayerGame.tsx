"use client";

import { useEffect, useState } from "react";
import { LiveStatus } from "@/core/realtime/LiveStatus";
import { useLiveMatch } from "@/core/realtime/use-live-match";
import { Anchor, Copy, Radio, RefreshCw, RotateCw, Trash2, Users } from "lucide-react";
import { createBoard, randomFleet, keyOf, placeShip, sameCell } from "../engine";
import { BOARD_SIZE, FLEET, type Board, type Coordinate, type Orientation } from "../types";
import styles from "./multiplayer.module.css";
import shipStyles from "./multiplayer-ships.module.css";
import { ChatPanel, type ChatMessage } from "@/modules/board-games/components/ChatPanel";

type MatchView = {
  id: string; roomCode: string; status: "WAITING" | "PLACEMENT" | "ACTIVE" | "FINISHED" | "ABANDONED"; version: number;
  side: "host" | "guest"; host: { id: string; name: string }; guest: { id: string; name: string } | null;
  hostReady: boolean; guestReady: boolean; ownBoard: Board | null; opponentBoard: Board | null; turnUserId: string | null; winnerId: string | null;
  shots: Array<{ by: string; coordinate: string; result: "hit" | "miss" | "sunk"; at: string }>;
  messages: ChatMessage[];
};

const SHIP_IMAGES: Record<string, string> = {
  carrier: "/games/battleship/ship-carrier.png", battleship: "/games/battleship/ship-battleship.png",
  cruiser: "/games/battleship/ship-cruiser.png", submarine: "/games/battleship/ship-submarine.png", destroyer: "/games/battleship/ship-destroyer.png",
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Yêu cầu thất bại");
  return data;
}

function ShipArtwork({ board, enemy }: { board: Board; enemy?: boolean }) {
  return <>{board.ships.map((ship) => {
    const sunk = ship.hits.length === ship.size; if (enemy && !sunk) return null;
    const horizontal = ship.cells[0]?.row === ship.cells[1]?.row; const start = ship.cells[0];
    const style = { "--col": start.col, "--row": start.row, "--size": ship.size } as React.CSSProperties;
    return <i key={ship.id} className={`${shipStyles.shipArt} ${horizontal ? shipStyles.horizontal : shipStyles.vertical} ${sunk ? shipStyles.destroyed : ""}`} style={style}><span style={{ backgroundImage: `url(${SHIP_IMAGES[ship.id]})` }} /></i>;
  })}</>;
}

function MiniBoard({ board, enemy, disabled, onCell, onHover, preview = [] }: { board: Board; enemy?: boolean; disabled?: boolean; onCell?: (cell: Coordinate) => void; onHover?: (cell: Coordinate | null) => void; preview?: Coordinate[] }) {
  return <div className={`${styles.board} ${shipStyles.artBoard}`} role="grid">{Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, index) => {
    const cell = { row: Math.floor(index / BOARD_SIZE), col: index % BOARD_SIZE }; const shot = board.shots[keyOf(cell)];
    const ship = board.ships.find((item) => item.cells.some((part) => sameCell(part, cell))); const showShip = ship && !enemy;
    const isPreview = preview.some((part) => sameCell(part, cell));
    return <button type="button" role="gridcell" aria-label={`${"ABCDEFGHIJ"[cell.col]}${cell.row + 1}`} key={keyOf(cell)} disabled={disabled || Boolean(shot) || !onCell} onClick={() => onCell?.(cell)} onMouseEnter={() => onHover?.(cell)} className={`${shipStyles.artCell} ${showShip ? styles.ship : ""} ${isPreview ? shipStyles.preview : ""} ${shot ? shipStyles.shot : ""} ${shot === "hit" ? styles.hit : shot === "miss" ? styles.miss : ""}`}>{shot === "hit" ? "×" : shot === "miss" ? "•" : ""}</button>;
  })}<ShipArtwork board={board} enemy={enemy} /></div>;
}

const API = "/api/battleship/matches";
type Payload = { match: MatchView | null; serverNow: number };

export function MultiplayerGame({ userId, onBack }: { userId: string; onBack: () => void }) {
  const { match, offset, opponent: presence, connection, apply, leave } = useLiveMatch<MatchView>(API);
  const [resume, setResume] = useState<{ match: MatchView; serverNow: number } | null>(null);
  const [code, setCode] = useState("");
  const [fleet, setFleet] = useState<Board>(createBoard); const [selectedShip, setSelectedShip] = useState<string>(FLEET[0].id);
  const [orientation, setOrientation] = useState<Orientation>("horizontal"); const [hover, setHover] = useState<Coordinate | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");

  // trận còn dở (tải lại trang, đổi máy, lỡ thoát ra)
  const inMatch = !!match;
  useEffect(() => {
    if (inMatch) return;
    let stale = false;
    void request<Payload>(API, { cache: "no-store" })
      .then((d) => !stale && setResume(d.match ? { match: d.match, serverNow: d.serverNow } : null))
      .catch(() => {});
    return () => { stale = true; };
  }, [inMatch]);

  const run = async (url: string, body: object, fallback: string) => {
    setError("");
    try {
      const data = await request<Payload>(url, { method: "POST", body: JSON.stringify(body) });
      if (data.match) apply({ match: data.match, serverNow: data.serverNow });
      return true;
    } catch (reason) { setError(reason instanceof Error ? reason.message : fallback); return false; }
  };
  const busyRun = async (url: string, body: object, fallback: string) => { setBusy(true); const ok = await run(url, body, fallback); setBusy(false); return ok; };
  const create = () => { setFleet(createBoard()); return busyRun(API, { action: "create" }, "Không thể tạo phòng"); };
  const join = () => { setFleet(createBoard()); return busyRun(API, { action: "join", code }, "Không thể vào phòng"); };
  const ready = () => match && busyRun(`${API}/${match.id}/ready`, { board: fleet }, "Không thể sẵn sàng");
  const shoot = (coordinate: Coordinate) => { if (match && !busy) void busyRun(`${API}/${match.id}/fire`, { coordinate }, "Không thể khai hỏa"); };
  const sendMessage = async (text: string, kind: "text" | "sticker") => { if (match) await run(`${API}/${match.id}/messages`, { text, kind }, "Không thể gửi tin nhắn"); };
  const claim = () => { if (match) void run(`${API}/${match.id}/claim`, {}, "Chưa thể xử thắng"); };
  const resign = async () => {
    if (!match) return;
    const waiting = match.status === "WAITING";
    if (!waiting && !confirm("Bạn chắc chắn muốn đầu hàng?")) return;
    if ((await run(`${API}/${match.id}/resign`, {}, "Không thể rời trận")) && waiting) { leave(); setResume(null); }
  };
  const toMenu = () => { leave(); setResume(null); onBack(); };
  const selectedDefinition = FLEET.find((ship) => ship.id === selectedShip);
  const preview = selectedDefinition && hover ? Array.from({ length: selectedDefinition.size }, (_, index) => ({ row: hover.row + (orientation === "vertical" ? index : 0), col: hover.col + (orientation === "horizontal" ? index : 0) })) : [];
  const placeSelected = (cell: Coordinate) => {
    if (!selectedDefinition) return; const next = placeShip(fleet, selectedDefinition, cell, orientation);
    if (!next) { setError("Vị trí không hợp lệ hoặc đang chồng lên tàu khác"); return; }
    setFleet(next); setError(""); const unplaced = FLEET.find((definition) => !next.ships.some((ship) => ship.id === definition.id));
    if (unplaced) setSelectedShip(unplaced.id);
  };

  if (!match) return <main className={styles.shell}><header><p>REALTIME // MULTIPLAYER</p><h1>PHÒNG HẢI CHIẾN</h1><span>Tạo phòng riêng hoặc nhập mã từ người chơi khác.</span></header><section className={styles.lobby}><button disabled={busy} onClick={create}><Anchor /> TẠO PHÒNG MỚI</button><div><input value={code} maxLength={6} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="MÃ PHÒNG" /><button disabled={busy || code.length !== 6} onClick={join}><Users /> THAM GIA</button></div></section>{resume && <section className={styles.lobby}><button onClick={() => apply(resume)}><Radio /> VÀO LẠI TRẬN {resume.match.roomCode}</button></section>}{error && <p className={styles.error}>{error}</p>}<button className={styles.back} onClick={onBack}>QUAY LẠI MENU</button></main>;

  const ownReady = match.side === "host" ? match.hostReady : match.guestReady; const opponentReady = match.side === "host" ? match.guestReady : match.hostReady;
  const myTurn = match.turnUserId === userId; const opponent = match.side === "host" ? match.guest : match.host;
  if (match.status === "WAITING") return <main className={styles.shell}><header><p>PRIVATE ROOM // WAITING</p><h1>CHỜ ĐỐI THỦ</h1></header><section className={styles.roomCode}><span>MÃ PHÒNG</span><strong>{match.roomCode}</strong><button onClick={() => void navigator.clipboard.writeText(match.roomCode)}><Copy /> SAO CHÉP</button></section><p className={styles.pulse}><Radio /> Gửi mã này cho bạn bè. Phòng sẽ tự cập nhật khi họ tham gia.</p><LiveStatus connection={connection} opponent={presence} offset={offset} />{error && <p className={styles.error}>{error}</p>}<button className={styles.back} onClick={() => void resign()}>HỦY PHÒNG</button><button className={styles.back} onClick={onBack}>QUAY LẠI MENU</button></main>;

  if (match.status === "PLACEMENT") return <main className={styles.shell}><header><p>FLEET DEPLOYMENT // ONLINE</p><h1>BỐ TRÍ HẠM ĐỘI</h1><span>{opponent?.name ?? "Đối thủ"}: {opponentReady ? "READY" : "ĐANG BỐ TRÍ"} · Bạn đã đặt {fleet.ships.length}/5 tàu</span></header><div className={styles.deploy}><section><MiniBoard board={fleet} disabled={ownReady} onCell={placeSelected} onHover={setHover} preview={preview} /></section><aside><h2>DANH SÁCH HẠM ĐỘI</h2><p>Chọn tàu rồi bấm vào một ô để đặt. Đội hình chỉ gửi tới máy chủ, đối thủ không nhìn thấy.</p><div className={shipStyles.fleetPicker}>{FLEET.map((definition) => <button key={definition.id} disabled={ownReady} className={selectedShip === definition.id ? shipStyles.selectedShip : ""} onClick={() => setSelectedShip(definition.id)}><Anchor /><span><b>{definition.name}</b><small>{definition.size} ô · {fleet.ships.some((ship) => ship.id === definition.id) ? "ĐÃ ĐẶT" : "CHỜ ĐẶT"}</small></span></button>)}</div><div className={shipStyles.placementActions}><button disabled={busy || ownReady} onClick={() => setOrientation((value) => value === "horizontal" ? "vertical" : "horizontal")}><RotateCw /> XOAY {orientation === "horizontal" ? "NGANG" : "DỌC"}</button><button disabled={busy || ownReady} onClick={() => { setFleet(randomFleet()); setError(""); }}><RefreshCw /> ĐẶT NGẪU NHIÊN</button><button disabled={busy || ownReady} onClick={() => setFleet(createBoard())}><Trash2 /> XÓA BỐ TRÍ</button></div><button disabled={busy || ownReady || fleet.ships.length !== FLEET.length} className={styles.primary} onClick={ready}>{ownReady ? "ĐÃ SẴN SÀNG" : "READY — VÀO TRẬN"}</button>{ownReady && <p className={styles.pulse}><Radio /> Đang chờ đối thủ...</p>}</aside></div>{error && <p className={styles.error}>{error}</p>}<LiveStatus connection={connection} opponent={presence} offset={offset} onClaim={ownReady && !opponentReady ? claim : undefined} /><button className={styles.back} onClick={() => void resign()}>ĐẦU HÀNG</button></main>;

  const over = match.status === "FINISHED" || match.status === "ABANDONED";
  const enemyBoard = match.opponentBoard ?? { ships: [], shots: {} }; const ownBoard = match.ownBoard ?? fleet;
  return <main className={styles.shell}><header><p>LIVE BATTLE</p><h1>{over ? match.winnerId === userId ? "VICTORY" : "DEFEAT" : myTurn ? "LƯỢT CỦA BẠN" : "ĐỐI THỦ ĐANG BẮN"}</h1><span>{match.host.name} VS {match.guest?.name}</span></header><LiveStatus connection={connection} opponent={presence} offset={offset} onClaim={!over && !myTurn ? claim : undefined} /><div className={styles.battle}><section><h2>LƯỚI TẤN CÔNG</h2><MiniBoard board={enemyBoard} enemy disabled={!myTurn || busy || match.status !== "ACTIVE"} onCell={shoot} /></section><section><h2>HẠM ĐỘI CỦA BẠN</h2><MiniBoard board={ownBoard} /></section><ChatPanel messages={match.messages ?? []} userId={userId} onSend={sendMessage} footer={over ? <button className={styles.primary} onClick={toMenu}>VỀ MENU</button> : <button type="button" onClick={() => void resign()}>ĐẦU HÀNG</button>}/></div>{error && <p className={styles.error}>{error}</p>}</main>;
}

