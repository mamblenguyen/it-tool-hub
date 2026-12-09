"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import { useLocalState } from "../local-state";
import { MAX_ITEMS, parseItems, pickIndex, secureRandom, sliceColors, splitTeams, targetAngle } from "./wheel";

const INITIAL = { text: "An\nBình\nChi\nDũng\nEm", removeWinner: false, history: [] as string[] };
const SPIN_MS = 5200;
const R = 200;

function slicePath(i: number, n: number) {
  if (n === 1) return `M ${R} ${R} m -${R} 0 a ${R} ${R} 0 1 0 ${2 * R} 0 a ${R} ${R} 0 1 0 -${2 * R} 0`;
  const a0 = ((i * 360) / n - 90) * (Math.PI / 180);
  const a1 = (((i + 1) * 360) / n - 90) * (Math.PI / 180);
  const [x0, y0, x1, y1] = [R + R * Math.cos(a0), R + R * Math.sin(a0), R + R * Math.cos(a1), R + R * Math.sin(a1)];
  return `M ${R} ${R} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R} ${R} 0 ${360 / n > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
}

const reducedQuery = "(prefers-reduced-motion: reduce)";
function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(reducedQuery);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function LuckyWheel({ userId }: { userId: string }) {
  const [state, setState] = useLocalState(`lucky-wheel:${userId}`, INITIAL);
  const items = parseItems(state.text);
  const colors = sliceColors(items.length);
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [teamCount, setTeamCount] = useState(2);
  const [teams, setTeams] = useState<string[][] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const spin = () => {
    if (spinning || items.length < 2) return;
    const index = pickIndex(items.length);
    const jitter = (secureRandom() - 0.5) * 0.8;
    setWinner(null);
    setAngle(targetAngle(index, items.length, angle, reduce ? 1 : 5, jitter));
    setSpinning(true);
    timer.current = setTimeout(() => {
      const won = items[index];
      setSpinning(false);
      setWinner(won);
      const rest = state.removeWinner ? (() => { const k = [...items]; k.splice(index, 1); return k.join("\n"); })() : state.text;
      setState({ ...state, text: rest, history: [won, ...state.history].slice(0, 20) });
    }, reduce ? 200 : SPIN_MS);
  };

  const fontSize = items.length > 30 ? 9 : items.length > 18 ? 12 : items.length > 10 ? 15 : 19;
  const maxChars = items.length > 30 ? 8 : items.length > 18 ? 11 : 15;

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_340px]">
      <section className="flex flex-col items-center gap-4 rounded-xl border bg-card p-5 shadow-xs">
        <div className="relative w-full max-w-[460px]">
          <div aria-hidden className="absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1">
            <div className="size-0 border-x-[14px] border-t-[26px] border-x-transparent border-t-foreground drop-shadow" />
          </div>
          {items.length >= 2 ? (
            <svg
              viewBox={`0 0 ${2 * R} ${2 * R}`}
              role="img"
              aria-label={`Vòng quay gồm ${items.length} mục`}
              className="w-full rounded-full border-4 border-foreground/80 shadow-lg"
              style={{ transform: `rotate(${angle}deg)`, transition: spinning ? `transform ${reduce ? 150 : SPIN_MS}ms cubic-bezier(0.12, 0.6, 0.1, 1)` : "none" }}
            >
              {items.map((label, i) => {
                const mid = ((i + 0.5) * 360) / items.length;
                return (
                  <g key={`${i}-${label}`}>
                    <path d={slicePath(i, items.length)} fill={colors[i]} stroke="#ffffff" strokeWidth={1.5} />
                    <text
                      x={R}
                      y={R}
                      transform={`rotate(${mid - 90} ${R} ${R}) translate(${R * 0.93} 0)`}
                      textAnchor="end"
                      dominantBaseline="central"
                      fontSize={fontSize}
                      fontWeight={700}
                      fill="#ffffff"
                      style={{ paintOrder: "stroke", stroke: "rgba(0,0,0,0.35)", strokeWidth: 2.5 }}
                    >
                      {clip(label, maxChars)}
                    </text>
                  </g>
                );
              })}
              <circle cx={R} cy={R} r={22} fill="#ffffff" stroke="#00000030" strokeWidth={2} />
            </svg>
          ) : (
            <div className="flex aspect-square items-center justify-center rounded-full border-4 border-dashed p-8 text-center text-sm text-muted-foreground">Nhập ít nhất 2 mục (mỗi dòng một mục) để bắt đầu quay.</div>
          )}
        </div>

        <Button type="button" size="default" className="h-11 px-8 text-base" onClick={spin} disabled={spinning || items.length < 2}>
          <RotateCw className={`size-5 ${spinning ? "animate-spin" : ""}`} /> {spinning ? "Đang quay…" : "Quay"}
        </Button>

        <div role="status" aria-live="polite" className="min-h-14 text-center">
          {winner && (
            <>
              <p className="text-sm text-muted-foreground">Kết quả</p>
              <p className="text-2xl font-bold">🎉 {winner}</p>
            </>
          )}
        </div>
      </section>

      <div className="space-y-4">
        <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <Label htmlFor="wheel-items" className="mb-0">Danh sách ({items.length}/{MAX_ITEMS})</Label>
            <Button type="button" variant="ghost" size="sm" onClick={() => setState({ ...state, text: "" })}><Trash2 className="size-4" /> Xóa hết</Button>
          </div>
          <Textarea id="wheel-items" rows={9} value={state.text} onChange={(e) => setState({ ...state, text: e.target.value })} disabled={spinning} placeholder={"Mỗi dòng một mục\nVí dụ:\nTrà sữa\nCơm tấm\nBún bò"} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={state.removeWinner} onChange={(e) => setState({ ...state, removeWinner: e.target.checked })} /> Loại mục đã trúng khỏi vòng quay</label>
        </section>

        <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="font-semibold">Chia đội ngẫu nhiên</h2>
          <div className="flex items-end gap-2">
            <div className="w-24"><Label htmlFor="team-n">Số đội</Label><Input id="team-n" type="number" min={2} max={20} value={teamCount} onChange={(e) => setTeamCount(Math.max(2, Math.min(20, Number(e.target.value) || 2)))} /></div>
            <Button type="button" variant="outline" disabled={items.length < 2} onClick={() => setTeams(splitTeams(items, teamCount))}>Chia đội</Button>
          </div>
          {teams && (
            <ul className="grid gap-2 text-sm">
              {teams.map((t, i) => <li key={i} className="rounded-lg border p-2"><b>Đội {i + 1}:</b> {t.join(", ") || "—"}</li>)}
            </ul>
          )}
        </section>

        {state.history.length > 0 && (
          <section className="space-y-2 rounded-xl border bg-card p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Lịch sử trúng</h2>
              <Button type="button" variant="ghost" size="sm" onClick={() => setState({ ...state, history: [] })}>Xóa</Button>
            </div>
            <ol className="list-decimal space-y-0.5 pl-5 text-sm">{state.history.map((h, i) => <li key={`${i}-${h}`}>{h}</li>)}</ol>
          </section>
        )}
      </div>
    </div>
  );
}
