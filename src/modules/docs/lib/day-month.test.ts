import { describe, expect, it } from "vitest";
import { formatDayMonth, latestDate } from "@/core/utils";

describe("formatDayMonth / latestDate", () => {
  it("formats dd/mm in Vietnam time", () => {
    expect(formatDayMonth("2026-10-28T10:00:00Z")).toBe("28/10");
    // 20:00 UTC on the 27th is already the 28th in Vietnam (UTC+7)
    expect(formatDayMonth("2026-10-27T20:00:00Z")).toBe("28/10");
    expect(formatDayMonth("2026-01-05T00:00:00Z")).toBe("05/01");
  });
  it("picks the latest date", () => {
    expect(latestDate(["2026-01-01T00:00:00Z", new Date("2026-03-01T00:00:00Z"), "2025-12-31T00:00:00Z"])?.toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect(latestDate([])).toBeUndefined();
  });
});
