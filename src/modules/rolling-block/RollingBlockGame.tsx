"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, CircleHelp, Gauge, Lightbulb, Lock, Pause, Play, RotateCcw, Settings, Star, Trophy, Undo2, Volume2, VolumeX, X } from "lucide-react";
import { initialState, move, solve, stars as rateStars, won, type Direction, type GameState } from "./engine";
import { LEVELS, WORLD_NAMES } from "./levels";
import { defaults, loadProgress, saveProgress, type Progress } from "./storage";
import styles from "./rolling-block.module.css";

type Screen = "menu" | "levels" | "game" | "complete" | "help" | "settings";

function beep(kind: "move" | "win" | "button", enabled: boolean) {
  if (!enabled) return;
  try { const Ctx = window.AudioContext || (window as typeof window & { webkitAudioContext: typeof AudioContext }).webkitAudioContext; const ctx = new Ctx(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.frequency.value = kind === "win" ? 660 : kind === "move" ? 180 : 320; gain.gain.setValueAtTime(.08, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + (kind === "win" ? .45 : .12)); osc.connect(gain).connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + (kind === "win" ? .45 : .12)); } catch { /* audio is optional */ }
}

export function RollingBlockGame({ userId }: { userId: string }) {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(userId));
  const [screen, setScreen] = useState<Screen>("menu");
  const [levelIndex, setLevelIndex] = useState(0);
  const level = LEVELS[levelIndex];
  const [state, setState] = useState<GameState>(() => initialState(level));
  const [history, setHistory] = useState<GameState[]>([]);
  const [moves, setMoves] = useState(0);
  const [paused, setPaused] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [shake, setShake] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => saveProgress(userId, progress), [progress, userId]);

  const start = useCallback((index: number) => { const safe = Math.max(0, Math.min(LEVELS.length - 1, index)); setLevelIndex(safe); setState(initialState(LEVELS[safe])); setHistory([]); setMoves(0); setPaused(false); setScreen("game"); setProgress((p) => ({ ...p, lastLevel: safe + 1 })); beep("button", progress.sound); }, [progress.sound]);
  const act = useCallback((direction: Direction) => {
    if (screen !== "game" || paused || animating) return;
    const next = move(level, state, direction);
    if (!next) { setShake(true); window.setTimeout(() => setShake(false), 260); return; }
    setHistory((h) => [...h, state]); setState(next); setMoves((m) => m + 1); setAnimating(true); beep("move", progress.sound);
    window.setTimeout(() => {
      setAnimating(false);
      if (won(level, next)) {
        const used = moves + 1; const earned = rateStars(used, level.par);
        setProgress((p) => ({ ...p, unlocked: Math.max(p.unlocked, Math.min(50, level.id + 1)), stars: { ...p.stars, [level.id]: Math.max(p.stars[level.id] ?? 0, earned) }, best: { ...p.best, [level.id]: Math.min(p.best[level.id] ?? Infinity, used) } }));
        beep("win", progress.sound); setScreen("complete");
      }
    }, progress.effects ? 260 : 0);
  }, [animating, level, moves, paused, progress.effects, progress.sound, screen, state]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { const d = ({ ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down" } as Record<string, Direction>)[e.key]; if (d) { e.preventDefault(); act(d); } };
    window.addEventListener("keydown", onKey, { passive: false }); return () => window.removeEventListener("keydown", onKey);
  }, [act]);
  const undo = () => { const previous = history.at(-1); if (!previous || animating) return; setState(previous); setHistory((h) => h.slice(0, -1)); setMoves((m) => Math.max(0, m - 1)); };
  const restart = () => start(levelIndex);

  return <main className={styles.shell}>
    <div className={styles.stars} aria-hidden>{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, top: `${(i * 61) % 100}%`, animationDelay: `${i * .11}s` }} />)}</div>
    <header className={styles.topbar}><button onClick={() => setScreen("menu")} className={styles.brand}><span className={styles.logo}>R</span><span>ROLLING <b>BLOCK</b></span></button><div className={styles.topActions}><button title="Âm thanh" onClick={() => setProgress((p) => ({ ...p, sound: !p.sound }))}>{progress.sound ? <Volume2 /> : <VolumeX />}</button><button title="Cài đặt" onClick={() => setScreen("settings")}><Settings /></button></div></header>

    {screen === "menu" && <section className={styles.hero}><div className={styles.heroBlock}><span /><span /></div><p className={styles.eyebrow}>A premium spatial puzzle</p><h1>ROLLING<br/><em>BLOCK</em></h1><p>Lăn khối năng lượng qua những hòn đảo lơ lửng. Chỉ một tư thế hoàn hảo mới mở được cổng.</p><div className={styles.menuButtons}><button className={styles.primary} onClick={() => start(Math.min(progress.lastLevel, progress.unlocked) - 1)}><Play /> {progress.lastLevel > 1 ? "TIẾP TỤC" : "CHƠI NGAY"}</button><button onClick={() => setScreen("levels")}><Gauge /> CHỌN MÀN</button><button onClick={() => setScreen("help")}><CircleHelp /> CÁCH CHƠI</button></div><small>50 thử thách · 5 thế giới · Chơi hoàn toàn offline</small></section>}

    {screen === "levels" && <Panel title="Chọn thử thách" close={() => setScreen("menu")}><div className={styles.worlds}>{WORLD_NAMES.map((world, wi) => <section key={world}><h3><span>WORLD {wi + 1}</span>{world}</h3><div className={styles.levelGrid}>{LEVELS.slice(wi * 10, wi * 10 + 10).map((l) => { const locked = l.id > progress.unlocked; return <button key={l.id} disabled={locked} onClick={() => start(l.id - 1)} className={progress.stars[l.id] ? styles.cleared : ""}><b>{locked ? <Lock /> : l.id}</b><span>{l.name}</span><i>{[1,2,3].map((s) => <Star key={s} fill={(progress.stars[l.id] ?? 0) >= s ? "currentColor" : "none"}/>)}</i></button>; })}</div></section>)}</div></Panel>}

    {screen === "help" && <Panel title="Cách chơi" close={() => setScreen("menu")}><div className={styles.help}><div className={styles.helpVisual}><div className={styles.miniBlock}/><ChevronRight/><div className={`${styles.miniBlock} ${styles.lie}`}/></div><h3>Lăn, đừng trượt</h3><p>Dùng WASD, phím mũi tên, D-pad hoặc vuốt trên bàn chơi. Khối chiếm 1 ô khi đứng và 2 ô khi nằm.</p><h3>Đứng thẳng trên cổng</h3><p>Bạn chỉ chiến thắng khi khối đứng chính xác trên ô đích phát sáng. Ô dễ vỡ không chịu được trọng lượng khi đứng.</p><h3>Lập kế hoạch</h3><p>Công tắc mở cầu. Undo quay lại một bước; Hint chỉ ra nước đi tiếp theo trong lời giải tối ưu.</p></div></Panel>}
    {screen === "settings" && <Panel title="Cài đặt" close={() => setScreen("menu")}><div className={styles.settings}>{([['sound','Âm thanh'],['effects','Hiệu ứng chuyển động'],['vibration','Rung thiết bị']] as const).map(([key, text]) => <label key={key}><span>{text}</span><input type="checkbox" checked={progress[key]} onChange={(e) => setProgress((p) => ({ ...p, [key]: e.target.checked }))}/></label>)}<button className={styles.danger} onClick={() => setProgress(defaults())}>Đặt lại tiến trình</button></div></Panel>}

    {screen === "game" && <section className={styles.game}>
      <div className={styles.hud}><button onClick={() => setScreen("levels")}>WORLD {level.world}</button><div><span>MÀN</span><b>{String(level.id).padStart(2,"0")}</b></div><div><span>BƯỚC</span><b>{moves}</b><small>TỐI ƯU {level.par}</small></div><button onClick={() => setPaused(true)}><Pause/></button></div>
      <Board level={level} state={state} previous={history.at(-1)} animating={animating} shake={shake} onSwipe={(d) => act(d)} touch={touch}/>
      <div className={styles.controls}><div className={styles.toolRow}><button onClick={undo} disabled={!history.length}><Undo2/>Undo</button><button onClick={restart}><RotateCcw/>Chơi lại</button><button onClick={() => { const hint = solve(level, state)?.[0]; if (hint) act(hint); }}><Lightbulb/>Gợi ý</button></div><Dpad act={act}/></div>
      {paused && <div className={styles.overlay}><h2>TẠM DỪNG</h2><button className={styles.primary} onClick={() => setPaused(false)}><Play/>TIẾP TỤC</button><button onClick={() => setScreen("levels")}>CHỌN MÀN</button></div>}
    </section>}

    {screen === "complete" && <div className={styles.overlay}><Trophy className={styles.trophy}/><p>HOÀN THÀNH</p><h2>MÀN {level.id}</h2><div className={styles.bigStars}>{[1,2,3].map((s) => <Star key={s} fill={rateStars(moves, level.par) >= s ? "currentColor" : "none"}/>)}</div><div className={styles.result}><span>Bước đi <b>{moves}</b></span><span>Tối ưu <b>{level.par}</b></span><span>Kỷ lục <b>{progress.best[level.id]}</b></span></div>{level.id < 50 && <button className={styles.primary} onClick={() => start(levelIndex + 1)}>MÀN TIẾP <ChevronRight/></button>}<button onClick={restart}><RotateCcw/>CHƠI LẠI</button><button onClick={() => setScreen("levels")}>CHỌN MÀN</button></div>}
  </main>;
}

function Panel({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) { return <section className={styles.panel}><div className={styles.panelHead}><div><p>ROLLING BLOCK</p><h2>{title}</h2></div><button onClick={close}><X/></button></div>{children}</section>; }
function Dpad({ act }: { act: (d: Direction) => void }) { return <div className={styles.dpad}><button aria-label="Lên" onClick={() => act("up")}><ArrowUp/></button><button aria-label="Trái" onClick={() => act("left")}><ArrowLeft/></button><i/><button aria-label="Phải" onClick={() => act("right")}><ArrowRight/></button><button aria-label="Xuống" onClick={() => act("down")}><ArrowDown/></button></div>; }
function Board({ level, state, previous, animating, shake, onSwipe, touch }: { level: (typeof LEVELS)[number]; state: GameState; previous?: GameState; animating: boolean; shake: boolean; onSwipe: (d: Direction) => void; touch: React.MutableRefObject<{x:number;y:number}|null> }) {
  const [rollProgress, setRollProgress] = useState(1);
  useEffect(() => {
    if (!animating || !previous) return;
    let frame = 0;
    const started = performance.now();
    const tick = (now:number) => { const value=Math.min(1,(now-started)/250); setRollProgress(value); if(value<1) frame=requestAnimationFrame(tick); };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[animating,previous]);
  const tileW = 72, tileH = 38, zScale = 32, thickness = 7;
  const project = (x: number, y: number, z = 0) => ({ x: (x - y) * tileW / 2, y: (x + y) * tileH / 2 - z * zScale });
  const points = (...items: {x:number;y:number}[]) => items.map((point) => `${point.x},${point.y}`).join(" ");
  const tileCorners = (x:number,y:number,z=0) => [project(x,y,z),project(x+1,y,z),project(x+1,y+1,z),project(x,y+1,z)];
  const allPoints = level.tiles.flatMap((tile) => [...tileCorners(tile.x,tile.y),...tileCorners(tile.x,tile.y,-thickness/zScale)]);
  const minX=Math.min(...allPoints.map((point)=>point.x))-70,maxX=Math.max(...allPoints.map((point)=>point.x))+70,minY=Math.min(...allPoints.map((point)=>point.y))-105,maxY=Math.max(...allPoints.map((point)=>point.y))+70;
  const sortedTiles=[...level.tiles].sort((a,b)=>(a.x+a.y)-(b.x+b.y));
  type Point3={x:number;y:number;z:number};
  const dimensions=(block:GameState["block"])=>({w:block.orientation==="x"?2:1,d:block.orientation==="y"?2:1,h:block.orientation==="upright"?2:1});
  const makeVertices=(block:GameState["block"])=>{const {w,d,h}=dimensions(block),x=block.x,y=block.y;return [{x,y,z:0},{x:x+w,y,z:0},{x:x+w,y:y+d,z:0},{x,y:y+d,z:0},{x,y,z:h},{x:x+w,y,z:h},{x:x+w,y:y+d,z:h},{x,y:y+d,z:h}] as Point3[];};
  const current=state.block,old=previous?.block;
  let vertices=makeVertices(current);
  if(animating&&old&&rollProgress<1){
    const oldDim=dimensions(old),nextDim=dimensions(current),oldCX=old.x+oldDim.w/2,oldCY=old.y+oldDim.d/2,nextCX=current.x+nextDim.w/2,nextCY=current.y+nextDim.d/2;
    const dx=nextCX-oldCX,dy=nextCY-oldCY,angle=(Math.PI/2)*rollProgress;
    const direction:Direction=Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up");
    vertices=makeVertices(old).map((point)=>{
      if(direction==="right"||direction==="left"){const pivot=direction==="right"?old.x+oldDim.w:old.x,sign=direction==="right"?1:-1,rx=point.x-pivot,c=Math.cos(sign*angle),s=Math.sin(sign*angle);return{x:pivot+rx*c+point.z*s,y:point.y,z:-rx*s+point.z*c};}
      const pivot=direction==="down"?old.y+oldDim.d:old.y,sign=direction==="down"?-1:1,ry=point.y-pivot,c=Math.cos(sign*angle),s=Math.sin(sign*angle);return{x:point.x,y:pivot+ry*c-point.z*s,z:ry*s+point.z*c};
    });
  }
  const projectedVertices=vertices.map((point)=>project(point.x,point.y,point.z));
  const faces=[{i:[0,1,5,4],c:styles.svgBlockBack},{i:[0,3,7,4],c:styles.svgBlockBack},{i:[1,2,6,5],c:styles.svgBlockSideX},{i:[3,2,6,7],c:styles.svgBlockSideY},{i:[4,5,6,7],c:styles.svgBlockTop}].map(face=>({...face,depth:face.i.reduce((sum,index)=>sum+projectedVertices[index].y,0)/face.i.length})).sort((a,b)=>a.depth-b.depth);
  // React refs intentionally track a gesture without causing a render.
  return <div className={`${styles.board} ${shake?styles.shake:""}`} onTouchStart={e=>{const t=e.touches[0];touch.current={x:t.clientX,y:t.clientY}}} onTouchEnd={e=>{if(!touch.current)return;const t=e.changedTouches[0],dx=t.clientX-touch.current.x,dy=t.clientY-touch.current.y;touch.current=null;if(Math.max(Math.abs(dx),Math.abs(dy))<28)return;onSwipe(Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up"));}}>
    <svg className={styles.svgBoard} viewBox={`${minX} ${minY} ${maxX-minX} ${maxY-minY}`} role="img" aria-label={`Bàn chơi ${level.name}`}>
      <defs><linearGradient id="stone" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f8faf9"/><stop offset="1" stopColor="#b9c3c3"/></linearGradient><linearGradient id="brickTop" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ff5a9e"/><stop offset="1" stopColor="#bd1e65"/></linearGradient></defs>
      {sortedTiles.map(tile=>{const c=tileCorners(tile.x,tile.y),down=c.map(point=>({x:point.x,y:point.y+thickness}));const inactive=tile.kind==="bridge"&&(!tile.id||!state.mechanisms.active.includes(tile.id));return <g key={`${tile.x},${tile.y}`} opacity={inactive ? .15 : 1}>
        <polygon points={points(c[1],c[2],down[2],down[1])} className={styles.svgTileSideX}/><polygon points={points(c[2],c[3],down[3],down[2])} className={styles.svgTileSideY}/>
        <polygon points={points(...c)} className={`${styles.svgTileTop} ${styles[`svg_${tile.kind}`]}`}/>
        {tile.kind==="goal"&&<ellipse cx={project(tile.x+.5,tile.y+.5).x} cy={project(tile.x+.5,tile.y+.5).y} rx="16" ry="8" className={styles.svgGoal}/>} {tile.kind==="switch"&&<ellipse cx={project(tile.x+.5,tile.y+.5).x} cy={project(tile.x+.5,tile.y+.5).y} rx="10" ry="5" className={styles.svgSwitch}/>} 
      </g>})}
      <g>{faces.map((face,index)=><polygon key={index} points={points(...face.i.map(vertex=>projectedVertices[vertex]))} className={face.c}/>)}</g>
    </svg><div className={styles.boardLabel}>{level.name}</div>
  </div>;
}
