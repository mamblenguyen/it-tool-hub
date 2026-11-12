import { beforeEach, describe, expect, it } from "vitest";

import { getResolvedToolSetting, resolveToolConfig } from "@/core/tool-settings";

describe("tool settings resolution", () => {
  beforeEach(() => {
    process.env.VOICE_DEFAULT_LANGUAGE = "en-US";
    delete process.env.TASKS_DEFAULT_VIEW;
  });

  it("uses the configured database value before falling back to environment defaults", async () => {
    const settings = await resolveToolConfig("voice");
    expect(settings.VOICE_DEFAULT_LANGUAGE).toBe("en-US");
    expect(await getResolvedToolSetting("tasks", "TASKS_DEFAULT_VIEW", "board")).toBe("board");
  });
});
