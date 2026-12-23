import { afterEach, describe, expect, it, vi } from "vitest";
import { AWAY_WIN_MS, connect, OFFLINE_GRACE_MS, presence, publish, subscribe } from "./hub";

afterEach(() => vi.useRealTimers());

describe("realtime hub", () => {
  it("phát cho đúng chủ đề và dừng sau khi hủy đăng ký", () => {
    const listener = vi.fn();
    const off = subscribe("t1", listener);
    publish("t1");
    publish("khac");
    off();
    publish("t1");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("mất kết nối ngắn vẫn online; lâu thì offline và có mốc xử thắng", () => {
    vi.useFakeTimers();
    const leaveA = connect("t2", "a");
    const leaveB = connect("t2", "a");
    leaveA();
    leaveA(); // gọi lặp không trừ hai lần
    expect(presence("t2", "a")?.online).toBe(true);
    leaveB();
    const left = Date.now();
    expect(presence("t2", "a")?.online).toBe(true);
    vi.advanceTimersByTime(OFFLINE_GRACE_MS + 1);
    expect(presence("t2", "a")).toEqual({ online: false, claimAt: left + AWAY_WIN_MS });
  });
});
