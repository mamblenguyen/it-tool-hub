"use client";

import { useCallback, useEffect, useState } from "react";
import type { LivePayload } from "./stream";

export type Connection = "connecting" | "live" | "offline";
type Versioned = { id: string; version: number };
type Live<T> = { match: T; offset: number; opponent: LivePayload["opponent"] };

/**
 * Trạng thái một trận, nhận đẩy từ máy chủ. Phản hồi đến muộn (phiên bản cũ hơn) bị bỏ qua.
 * `streamUrl(id)` là endpoint SSE, `matchUrl(id)` là GET dùng dự phòng khi luồng đang đứt.
 */
export function useLiveMatch<T extends Versioned>(base: string) {
  const [live, setLive] = useState<Live<T> | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");

  const apply = useCallback((payload: { match: T; serverNow?: number; opponent?: LivePayload["opponent"] }) => {
    setLive((prev) => {
      const same = prev?.match.id === payload.match.id ? prev : null;
      if (same && payload.match.version < same.match.version) return same;
      return {
        match: payload.match,
        offset: payload.serverNow ? payload.serverNow - Date.now() : (same?.offset ?? 0),
        opponent: payload.opponent !== undefined ? payload.opponent : (same?.opponent ?? null),
      };
    });
  }, []);
  const leave = useCallback(() => {
    setLive(null);
    setConnection("connecting");
  }, []);

  const id = live?.match.id;
  useEffect(() => {
    if (!id) return;
    let source: EventSource | null = null;
    let open = false;
    const start = () => {
      source?.close();
      source = new EventSource(`${base}/${id}/stream`);
      source.onopen = () => {
        open = true;
        setConnection("live");
      };
      source.onmessage = (event) => apply(JSON.parse(event.data));
      source.onerror = () => {
        open = false;
        setConnection("offline");
      };
    };
    start();
    // luồng đứt: vẫn cập nhật bằng GET và thử mở lại nếu trình duyệt đã bỏ cuộc
    const fallback = window.setInterval(async () => {
      if (open || document.hidden) return;
      try {
        const res = await fetch(`${base}/${id}`, { cache: "no-store" });
        if (res.ok) apply(await res.json());
        if (source?.readyState === EventSource.CLOSED) start();
      } catch {
        /* mất mạng: lần sau thử lại */
      }
    }, 3_000);
    // điện thoại mở lại sau khi khóa màn hình: nối lại ngay
    const wake = () => {
      if (!document.hidden) start();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.clearInterval(fallback);
      source?.close();
    };
  }, [base, id, apply]);

  return { match: live?.match ?? null, offset: live?.offset ?? 0, opponent: live?.opponent ?? null, connection, apply, leave };
}

/** Vẽ lại mỗi `ms` để đồng hồ chạy. Trả về giờ hiện tại của máy người chơi. */
export function useNow(ms = 500) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(timer);
  }, [ms]);
  return now;
}
