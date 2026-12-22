import { describe, expect, it } from "vitest";
import { launchTarget } from "./target";

describe("mở app đã cài", () => {
  it("điện thoại vào trang tất cả công cụ, máy tính vào Hôm nay", () => {
    expect(launchTarget("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("/tools");
    expect(launchTarget("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Mobile Safari/537.36")).toBe("/tools");
    expect(launchTarget("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0")).toBe("/today");
  });
});
