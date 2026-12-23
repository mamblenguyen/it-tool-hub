"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { shouldPause } from "./idle";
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
  const status = useRef<string | undefined>(undefined);
  useEffect(() => {
    status.current = (live?.match as { status?: string } | undefined)?.status;
  });
  useEffect(() => {
    if (!id) return;
    let source: EventSource | null = null;
    let open = false;
    let paused = false;
    let activeAt = Date.now();
    let lastData = "";
    const start = () => {
      paused = false;
      source?.close();
      source = new EventSource(`${base}/${id}/stream`);
      source.onopen = () => {
        open = true;
        setConnection("live");
      };
      source.onmessage = (event) => {
        const data = JSON.parse(event.data);
        // nối lại cũng nhận một bản y như cũ: chỉ tính là có chuyện mới khi trận thật sự đổi
        const key = JSON.stringify(data.match);
        if (key !== lastData) activeAt = Date.now();
        lastData = key;
        apply(data);
      };
      source.onerror = () => {
        open = false;
        setConnection("offline");
      };
    };
    start();
    // luồng đứt: vẫn cập nhật bằng GET và thử mở lại nếu trình duyệt đã bỏ cuộc
    const fallback = window.setInterval(async () => {
      if (open || paused || document.hidden) return;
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
      if (document.hidden) return;
      activeAt = Date.now();
      start();
    };
    // người chơi chạm lại vào trang: nối lại nếu đã tạm ngừng
    const touch = () => {
      activeAt = Date.now();
      if (paused) start();
    };
    const idle = window.setInterval(() => {
      if (paused || !shouldPause(status.current, document.hidden, Date.now() - activeAt)) return;
      paused = true;
      open = false;
      source?.close();
      setConnection("offline");
    }, 15_000);
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.clearInterval(fallback);
      window.clearInterval(idle);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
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
