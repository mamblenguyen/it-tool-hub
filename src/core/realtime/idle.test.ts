import { describe, expect, it } from "vitest";
import { ENDED_QUIET_MS, IDLE_QUIET_MS, shouldPause, WAITING_HIDDEN_MS } from "./idle";

describe("ngừng luồng realtime khi không còn ai xem", () => {
  it("trận đã xong: ẩn tab thì ngừng ngay, còn mở thì ngừng sau vài phút", () => {
    expect(shouldPause("FINISHED", true, 0)).toBe(true);
    expect(shouldPause("ABANDONED", false, ENDED_QUIET_MS - 1)).toBe(false);
    expect(shouldPause("FINISHED", false, ENDED_QUIET_MS)).toBe(true);
  });
  it("đang đấu: chuyển tab một lúc không bị ngắt", () => {
    expect(shouldPause("ACTIVE", true, WAITING_HIDDEN_MS)).toBe(false);
    expect(shouldPause("ACTIVE", false, IDLE_QUIET_MS)).toBe(true);
  });
  it("phòng chờ bị bỏ quên", () => {
    expect(shouldPause("WAITING", true, WAITING_HIDDEN_MS)).toBe(true);
    expect(shouldPause("WAITING", false, WAITING_HIDDEN_MS)).toBe(false);
    expect(shouldPause("WAITING", false, IDLE_QUIET_MS)).toBe(true);
  });
});
