"use client";
import { ONLINE_GAMES_ENABLED } from "@/core/features";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Anchor, Crosshair, HelpCircle, RotateCw, Settings, Shuffle, Volume2, VolumeX, Waves } from "lucide-react";
import { chooseAiShot } from "./ai";
import { createBoard, fire, hasWon, isSunk, keyOf, placeShip, randomFleet, sameCell } from "./engine";
import { BOARD_SIZE, FLEET, type Board, type Coordinate, type Difficulty, type Orientation } from "./types";
import styles from "./battleship.module.css";
import fixes from "./battleship-fixes.module.css";
import { MultiplayerGame } from "./multiplayer/MultiplayerGame";

type Screen = "home" | "placement" | "battle" | "result" | "online";
type LogLine = { id: number; text: string; tone: "hit" | "miss" | "info" };
type Stats = { wins: number; losses: number; games: number };
const EMPTY_STATS: Stats = { wins: 0, losses: 0, games: 0 };
const COLUMNS = "ABCDEFGHIJ";
const SHIP_IMAGES: Record<string, string> = {
  carrier: "/games/battleship/ship-carrier.png",
  battleship: "/games/battleship/ship-battleship.png",
  cruiser: "/games/battleship/ship-cruiser.png",
  submarine: "/games/battleship/ship-submarine.png",
  destroyer: "/games/battleship/ship-destroyer.png",
};

function coordLabel(cell: Coordinate) { return `${COLUMNS[cell.col]}${cell.row + 1}`; }

function Radar() {
  return <div className={styles.radar} aria-label="Radar chiến thuật"><i /><span /><b /><em /></div>;
}

function ShipArtwork({ board, enemy }: { board: Board; enemy: boolean }) {
  return <>{board.ships.map((ship) => {
    if (enemy && !isSunk(ship)) return null;
    const horizontal = ship.cells[0]?.row === ship.cells[1]?.row;
    const start = ship.cells[0];
    const style = {
      "--ship-col": start.col,
      "--ship-row": start.row,
      "--ship-size": ship.size,
    } as CSSProperties;
    return <div key={ship.id} aria-hidden className={`${fixes.shipOverlay} ${horizontal ? fixes.shipHorizontal : fixes.shipVertical} ${isSunk(ship) ? fixes.shipDestroyed : ""}`} style={style}><i style={{ backgroundImage: `url(${SHIP_IMAGES[ship.id]})` }} /></div>;
  })}</>;
}

function BoardGrid({ board, enemy = false, selected, preview = [], onCell, onHover, label }: { board: Board; enemy?: boolean; selected?: Coordinate | null; preview?: Coordinate[]; onCell?: (cell: Coordinate) => void; onHover?: (cell: Coordinate | null) => void; label: string }) {
  const cells = Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, i) => ({ row: Math.floor(i / BOARD_SIZE), col: i % BOARD_SIZE }));
  return <div className={styles.boardWrap}>
    <div className={styles.columns}>{COLUMNS.split("").map((c) => <span key={c}>{c}</span>)}</div>
    <div className={styles.rows}>{Array.from({ length: 10 }, (_, i) => <span key={i}>{i + 1}</span>)}</div>
    <div className={`${styles.board} ${fixes.squareBoard}`} role="grid" aria-label={label} onMouseLeave={() => onHover?.(null)}>
      {cells.map((cell) => {
        const key = keyOf(cell); const shot = board.shots[key];
        const ship = board.ships.find((s) => s.cells.some((c) => sameCell(c, cell)));
        const showShip = ship && (!enemy || isSunk(ship));
        const isPreview = preview.some((c) => sameCell(c, cell));
        const active = selected && sameCell(selected, cell);
        const className = [styles.cell, fixes.squareCell, shot && fixes.shotCell, showShip && styles.ship, shot === "hit" && styles.hit, shot === "miss" && styles.miss, ship && isSunk(ship) && styles.sunk, isPreview && styles.preview, active && styles.selected].filter(Boolean).join(" ");
        return <button type="button" role="gridcell" aria-label={`${coordLabel(cell)}${shot ? `, ${shot}` : ""}`} disabled={!onCell || Boolean(enemy && shot)} className={className} key={key} onClick={() => onCell?.(cell)} onMouseEnter={() => onHover?.(cell)}>{shot === "hit" ? "✕" : shot === "miss" ? "•" : ""}</button>;
      })}<ShipArtwork board={board} enemy={enemy} />
    </div>
  </div>;
}

function Fleet({ board }: { board: Board }) {
  return <div className={styles.fleet}>{FLEET.map((definition) => {
    const ship = board.ships.find((item) => item.id === definition.id); const hits = ship?.hits.length ?? 0;
    return <div className={styles.fleetRow} key={definition.id}><span>{definition.name}</span><span className={styles.pips}>{Array.from({ length: definition.size }, (_, i) => <i className={i < hits ? styles.damage : ""} key={i} />)}</span><small>{ship && isSunk(ship) ? "SUNK" : ship ? `${definition.size - hits}/${definition.size}` : "CHƯA ĐẶT"}</small></div>;
  })}</div>;
}

export function BattleshipApp({ userId, playerName }: { userId: string; playerName: string }) {
  const storageKey = `battleship:${userId}`;
  const [screen, setScreen] = useState<Screen>("home");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [sound, setSound] = useState(true);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [player, setPlayer] = useState<Board>(createBoard);
  const [enemy, setEnemy] = useState<Board>(createBoard);
  const [orientation, setOrientation] = useState<Orientation>("horizontal");
  const [selectedShip, setSelectedShip] = useState(FLEET[0].id as string);
  const [hover, setHover] = useState<Coordinate | null>(null);
  const [target, setTarget] = useState<Coordinate | null>(null);
  const [turn, setTurn] = useState<"player" | "ai">("player");
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [victory, setVictory] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);
  const storageReady = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as { stats?: Stats; difficulty?: Difficulty; sound?: boolean } | null; if (saved?.stats) setStats(saved.stats); if (saved?.difficulty) setDifficulty(saved.difficulty); if (typeof saved?.sound === "boolean") setSound(saved.sound); } catch { /* ignore invalid legacy data */ }
      storageReady.current = true;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [storageKey]);
  useEffect(() => { if (storageReady.current) localStorage.setItem(storageKey, JSON.stringify({ stats, difficulty, sound })); }, [difficulty, sound, stats, storageKey]);
  useEffect(() => { if (screen !== "battle") return; const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000); return () => window.clearInterval(id); }, [screen, startedAt]);

  const beep = useCallback((tone: "fire" | "hit" | "miss" | "win") => { if (!sound) return; const AudioCtx = window.AudioContext || window.webkitAudioContext; if (!AudioCtx) return; const ctx = audioRef.current ?? new AudioCtx(); audioRef.current = ctx; const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.type = tone === "hit" ? "sawtooth" : "sine"; osc.frequency.value = tone === "win" ? 660 : tone === "hit" ? 110 : tone === "miss" ? 180 : 320; gain.gain.setValueAtTime(0.06, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25); osc.connect(gain).connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.26); }, [sound]);
  const addLog = useCallback((text: string, tone: LogLine["tone"] = "info") => setLogs((items) => [{ id: Date.now() + Math.random(), text, tone }, ...items].slice(0, 18)), []);

  const beginPlacement = () => { setPlayer(createBoard()); setSelectedShip(FLEET[0].id); setScreen("placement"); };
  const preview = useMemo(() => { const def = FLEET.find((s) => s.id === selectedShip); if (!def || !hover) return []; return Array.from({ length: def.size }, (_, i) => ({ row: hover.row + (orientation === "vertical" ? i : 0), col: hover.col + (orientation === "horizontal" ? i : 0) })); }, [hover, orientation, selectedShip]);
  const placeSelected = (cell: Coordinate) => { const def = FLEET.find((s) => s.id === selectedShip); if (!def) return; const next = placeShip(player, def, cell, orientation); if (!next) { beep("miss"); return; } setPlayer(next); beep("fire"); const unplaced = FLEET.find((s) => s.id !== def.id && !next.ships.some((ship) => ship.id === s.id)); setSelectedShip(unplaced?.id ?? def.id); };
  const startBattle = () => { if (player.ships.length !== FLEET.length) return; setEnemy(randomFleet()); setLogs([{ id: 1, text: "Hạm đội đã vào vị trí. Chờ lệnh khai hỏa!", tone: "info" }]); setTarget(null); setTurn("player"); setStartedAt(Date.now()); setElapsed(0); setScreen("battle"); };
  const finish = useCallback((won: boolean) => { setVictory(won); setStats((value) => ({ wins: value.wins + Number(won), losses: value.losses + Number(!won), games: value.games + 1 })); beep(won ? "win" : "hit"); setScreen("result"); }, [beep]);

  useEffect(() => {
    if (screen !== "battle" || turn !== "ai") return;
    const id = window.setTimeout(() => {
      const coordinate = chooseAiShot(player, difficulty); const result = fire(player, coordinate); if (!result) return;
      setPlayer(result.board); addLog(`Đối thủ bắn ${coordLabel(coordinate)}: ${result.kind.toUpperCase()}${result.ship && result.kind === "sunk" ? ` ${result.ship.name}` : ""}`, result.kind === "miss" ? "miss" : "hit"); beep(result.kind === "miss" ? "miss" : "hit");
      if (hasWon(result.board)) finish(false); else if (result.kind === "miss") setTurn("player");
    }, 700);
    return () => window.clearTimeout(id);
  }, [addLog, beep, difficulty, finish, player, screen, turn]);

  const shoot = () => { if (!target || turn !== "player") return; beep("fire"); const result = fire(enemy, target); if (!result) return; setEnemy(result.board); addLog(`Bạn bắn ${coordLabel(target)}: ${result.kind.toUpperCase()}${result.ship && result.kind === "sunk" ? ` ${result.ship.name}` : ""}${result.kind !== "miss" ? " — được bắn tiếp" : ""}`, result.kind === "miss" ? "miss" : "hit"); beep(result.kind === "miss" ? "miss" : "hit"); setTarget(null); if (hasWon(result.board)) finish(true); else if (result.kind === "miss") setTurn("ai"); };
  const shots = Object.keys(enemy.shots).length; const hits = Object.values(enemy.shots).filter((s) => s === "hit").length;

  return <div className={styles.game}>
    <header className={styles.topbar}><div className={styles.brand}><Anchor /><div><strong>BATTLESHIP <span>ARENA</span></strong><small>ĐẤU TRƯỜNG HẢI CHIẾN</small></div></div><div className={styles.status}><span><i /> HỆ THỐNG TRỰC TUYẾN</span><button onClick={() => setSound((v) => !v)} aria-label={sound ? "Tắt âm thanh" : "Bật âm thanh"}>{sound ? <Volume2 /> : <VolumeX />}</button></div></header>

    {screen === "home" && <main className={styles.home}>
      <section className={styles.hero}><div className={styles.heroCopy}><p className={styles.eyebrow}>BỘ CHỈ HUY HẠM ĐỘI // 07</p><h1>BATTLESHIP<br /><span>ARENA</span></h1><p className={styles.tagline}>COMMAND YOUR FLEET. DESTROY YOUR ENEMY.</p><p className={styles.intro}>Triển khai hạm đội, khóa mục tiêu và làm chủ đại dương trong cuộc hải chiến chiến thuật cổ điển.</p><div className={styles.heroActions}><button className={styles.primary} onClick={beginPlacement}><Crosshair /> PLAY VS AI</button><button onClick={() => document.getElementById("how-to")?.scrollIntoView({ behavior: "smooth" })}><HelpCircle /> HOW TO PLAY</button></div></div><div className={styles.heroRadar}><Radar /><div className={styles.shipSilhouette}><Waves /><span>FLEET 05 // READY</span></div></div></section>
      <section className={styles.modeGrid}><button className={styles.mode} onClick={beginPlacement}><b>01</b><Crosshair /><strong>CLASSIC BATTLE</strong><span>Đấu AI · 10×10 · 5 tàu</span></button>{ONLINE_GAMES_ENABLED && <><button className={styles.mode} onClick={() => setScreen("online")}><b>02</b><Waves /><strong>MULTIPLAYER</strong><span>Realtime · Hai người chơi</span></button><button className={styles.mode} onClick={() => setScreen("online")}><b>03</b><Anchor /><strong>PRIVATE ROOM</strong><span>Tạo phòng hoặc nhập mã 6 ký tự</span></button></>}</section>
      <section className={styles.commandPanel}><div><h2><Settings /> THIẾT LẬP NHIỆM VỤ</h2><label>ĐỘ KHÓ AI<select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}><option value="easy">EASY — Bắn ngẫu nhiên</option><option value="normal">NORMAL — Truy đuổi mục tiêu</option><option value="hard">HARD — Săn theo xác suất</option></select></label></div><div className={styles.stats}><span><b>{stats.wins}</b>THẮNG</span><span><b>{stats.losses}</b>THUA</span><span><b>{stats.games ? Math.round(stats.wins / stats.games * 100) : 0}%</b>TỈ LỆ THẮNG</span></div></section>
      <section id="how-to" className={styles.howTo}><h2>QUY TRÌNH TÁC CHIẾN</h2><div><span><b>01</b>Chọn và bố trí đủ 5 chiến hạm.</span><span><b>02</b>Chọn tọa độ trên lưới đối phương.</span><span><b>03</b>Khai hỏa, truy dấu và đánh chìm toàn bộ hạm đội.</span></div></section>
    </main>}

    {screen === "online" && <MultiplayerGame userId={userId} onBack={() => setScreen("home")} />}

    {screen === "placement" && <main className={styles.placement}><section className={styles.sectionHead}><p>GIAI ĐOẠN 01 / TRIỂN KHAI</p><h1>BỐ TRÍ HẠM ĐỘI</h1><span>Đặt đủ 5 tàu. Tàu không được chồng lấn hoặc vượt khỏi khu vực tác chiến.</span></section><div className={styles.placementGrid}><section className={styles.panel}><div className={styles.panelTitle}><span>VÙNG BIỂN CỦA BẠN</span><b>{player.ships.length === 5 ? "READY" : `${player.ships.length}/5 DEPLOYED`}</b></div><BoardGrid board={player} preview={preview} onCell={placeSelected} onHover={setHover} label="Bàn bố trí hạm đội" /></section><aside className={styles.panel}><div className={styles.panelTitle}><span>DANH SÁCH HẠM ĐỘI</span></div><div className={styles.shipPicker}>{FLEET.map((ship) => <button key={ship.id} className={selectedShip === ship.id ? styles.activeShip : ""} onClick={() => setSelectedShip(ship.id)}><Anchor /><span><strong>{ship.name}</strong><small>{ship.size} Ô · {player.ships.some((s) => s.id === ship.id) ? "ĐÃ ĐẶT" : "CHỜ LỆNH"}</small></span></button>)}</div><div className={styles.controls}><button onClick={() => setOrientation((v) => v === "horizontal" ? "vertical" : "horizontal")}><RotateCw /> XOAY {orientation === "horizontal" ? "NGANG" : "DỌC"}</button><button onClick={() => { setPlayer(randomFleet()); beep("fire"); }}><Shuffle /> ĐẶT NGẪU NHIÊN</button><button onClick={() => setPlayer(createBoard())}>XÓA BỐ TRÍ</button><button className={styles.primary} disabled={player.ships.length !== 5} onClick={startBattle}><Crosshair /> READY — VÀO TRẬN</button><button onClick={() => setScreen("home")}>QUAY LẠI</button></div></aside></div></main>}

    {screen === "battle" && <main className={styles.battle}><section className={styles.battleHud}><div><small>HẠM ĐỘI ĐỒNG MINH</small><strong>{playerName.toUpperCase()}</strong><span>{player.ships.filter((s) => !isSunk(s)).length} TÀU CÒN LẠI</span></div><div className={turn === "player" ? styles.yourTurn : ""}><small>TRẠNG THÁI TRẬN ĐẤU</small><strong>{turn === "player" ? "LƯỢT CỦA BẠN" : "ĐỐI THỦ ĐANG NGẮM"}</strong><span>{String(Math.floor(elapsed / 60)).padStart(2, "0")}:{String(elapsed % 60).padStart(2, "0")}</span></div><div><small>ĐỐI THỦ</small><strong>AI // {difficulty.toUpperCase()}</strong><span>{enemy.ships.filter((s) => !isSunk(s)).length} TÀU CÒN LẠI</span></div></section><div className={styles.battleGrid}><section className={styles.panel}><div className={styles.panelTitle}><span>LƯỚI TẤN CÔNG</span><b>MỤC TIÊU: {target ? coordLabel(target) : "—"}</b></div><BoardGrid board={enemy} enemy selected={target} onCell={turn === "player" ? setTarget : undefined} label="Bàn đối phương" /><button className={styles.fireButton} disabled={!target || turn !== "player"} onClick={shoot}><Crosshair /> FIRE {target ? `// ${coordLabel(target)}` : ""}</button></section><section className={styles.panel}><div className={styles.panelTitle}><span>HẠM ĐỘI CỦA BẠN</span></div><BoardGrid board={player} label="Bàn của người chơi" /><Fleet board={player} /></section><aside className={styles.sideIntel}><section className={styles.panel}><div className={styles.panelTitle}><span>TACTICAL RADAR</span></div><Radar /><div className={styles.metrics}><span><b>{shots}</b>LƯỢT BẮN</span><span><b>{hits}</b>TRÚNG</span><span><b>{shots ? Math.round(hits / shots * 100) : 0}%</b>CHÍNH XÁC</span></div></section><section className={`${styles.panel} ${styles.log}`}><div className={styles.panelTitle}><span>NHẬT KÝ TÁC CHIẾN</span></div>{logs.map((line) => <p className={styles[line.tone]} key={line.id}><time>{new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time>{line.text}</p>)}</section></aside></div></main>}

    {screen === "result" && <main className={styles.result}><Radar /><p>NHIỆM VỤ HOÀN TẤT</p><h1 className={victory ? styles.victory : styles.defeat}>{victory ? "VICTORY" : "DEFEAT"}</h1><h2>{victory ? "TOÀN BỘ HẠM ĐỘI ĐỐI PHƯƠNG ĐÃ BỊ TIÊU DIỆT" : "HẠM ĐỘI CỦA BẠN ĐÃ BỊ ĐÁNH CHÌM"}</h2><div className={styles.resultStats}><span><b>{String(Math.floor(elapsed / 60)).padStart(2, "0")}:{String(elapsed % 60).padStart(2, "0")}</b>THỜI GIAN</span><span><b>{shots}</b>LƯỢT BẮN</span><span><b>{hits}</b>BẮN TRÚNG</span><span><b>{shots ? Math.round(hits / shots * 100) : 0}%</b>CHÍNH XÁC</span></div><div className={styles.heroActions}><button className={styles.primary} onClick={beginPlacement}>PLAY AGAIN</button><button onClick={() => setScreen("home")}>BACK TO MENU</button></div></main>}
  </div>;
}

declare global { interface Window { webkitAudioContext?: typeof AudioContext } }
