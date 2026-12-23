import { afterEach, describe, expect, it, vi } from "vitest";
import { endOfVNDay } from "@/modules/reminders/schedule";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("tính năng tắt trên Vercel", () => {
  it("mặc định bật đủ", async () => {
    const { isToolKey } = await import("@/core/tools/registry");
    const { NEWS_ENABLED, ONLINE_GAMES_ENABLED } = await import("./features");
    expect([NEWS_ENABLED, ONLINE_GAMES_ENABLED, isToolKey("news")]).toEqual([true, true, true]);
  });

  it("tắt thì bản tin biến mất, cờ không còn quảng cáo đấu online", async () => {
    vi.stubEnv("NEXT_PUBLIC_FEATURE_NEWS", "0");
    vi.stubEnv("NEXT_PUBLIC_FEATURE_ONLINE_GAMES", "0");
    vi.resetModules();
    const { TOOLS, isToolKey, isValidToolRole, getTool } = await import("@/core/tools/registry");
    expect(isToolKey("news")).toBe(false);
    expect(isValidToolRole("news", "READER")).toBe(false);
    expect(TOOLS.some((t) => t.key === "news")).toBe(false);
    expect(getTool("chess")!.description).not.toContain("realtime");
    expect(getTool("xiangqi")!.roles[0].description).not.toContain("multiplayer");
  });
});

describe("cuối ngày giờ Việt Nam", () => {
  it("gồm mọi giờ nhắc trong hôm nay, chưa sang ngày mai", () => {
    // cron chạy 00:00 UTC = 7 giờ sáng ở Việt Nam
    expect(endOfVNDay(new Date("2026-12-23T00:00:00Z")).toISOString()).toBe("2026-12-23T16:59:59.999Z");
  });
});
