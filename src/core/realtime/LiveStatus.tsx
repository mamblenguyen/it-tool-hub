"use client";

import type { LivePayload } from "./stream";
import { useNow, type Connection } from "./use-live-match";

const TEXT: Record<Connection, string> = { connecting: "Đang kết nối…", live: "Realtime", offline: "Mất kết nối, đang nối lại…" };
const DOT: Record<Connection, string> = { connecting: "bg-amber-400", live: "bg-emerald-400", offline: "bg-red-500" };

/** Dòng trạng thái kết nối của mình và đối thủ. `onClaim` chỉ truyền khi đang tới lượt đối thủ. */
export function LiveStatus({ connection, opponent, offset, onClaim }: { connection: Connection; opponent: LivePayload["opponent"]; offset: number; onClaim?: () => void }) {
  const now = useNow(1000) + offset;
  const away = opponent && !opponent.online;
  const wait = away && opponent.claimAt ? Math.max(0, Math.ceil((opponent.claimAt - now) / 1000)) : 0;
  return (
    <p role="status" className="my-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs">
      <span className="inline-flex items-center gap-1.5"><i aria-hidden className={`size-2 rounded-full ${DOT[connection]}`} />{TEXT[connection]}</span>
      {opponent && <span className="inline-flex items-center gap-1.5"><i aria-hidden className={`size-2 rounded-full ${away ? "bg-red-500" : "bg-emerald-400"}`} />Đối thủ {away ? "đã rời trận" : "đang online"}</span>}
      {away && onClaim && (wait > 0 ? <span>Được xử thắng sau {wait}s nếu họ không quay lại</span> : <button type="button" onClick={onClaim} className="rounded border px-2 py-0.5 font-semibold">Xử thắng</button>)}
    </p>
  );
}
