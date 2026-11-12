import { afterEach, describe, expect, it } from "vitest";

import { db } from "@/core/db";
import { getToolConfig, setToolSetting } from "@/core/tool-settings";
import { getToolSettings, TOOLS } from "@/core/tools/registry";
import { defaultValue, parseSetting, resolveSetting } from "@/core/tools/settings-spec";

const field = (key: string) => getToolSettings("listen-fill").find((f) => f.key === key) ?? getToolSettings("pdf-to-word").find((f) => f.key === key)!;

describe("tool setting specs", () => {
  it("every declared default is valid for its own field", () => {
    for (const tool of TOOLS) {
      for (const f of tool.settings) {
        expect(parseSetting(f, f.default, false), `${tool.key}.${f.key}`).toHaveProperty("value");
      }
    }
  });

  it("parses ints within range, bools and enums", () => {
    const mb = field("LISTEN_FILL_MAX_AUDIO_MB");
    expect(parseSetting(mb, "12", false)).toEqual({ value: 12 });
    expect(parseSetting(mb, "12", true)).toHaveProperty("error"); // Vercel caps uploads at 4MB
    expect(parseSetting(mb, "abc", false)).toHaveProperty("error");
    expect(parseSetting(field("PDF_TO_WORD_ENABLE_OCR"), "Tắt", false)).toEqual({ value: false });
    expect(parseSetting(field("LISTEN_FILL_DEFAULT_LANG"), "ja", false)).toEqual({ value: "ja" });
    expect(parseSetting(field("LISTEN_FILL_DEFAULT_LANG"), "xx", false)).toHaveProperty("error");
  });

  it("resolves database → environment → default and ignores invalid values", () => {
    const mb = field("LISTEN_FILL_MAX_AUDIO_MB");
    expect(resolveSetting(mb, { db: "3", env: "2" }, true)).toBe(3);
    expect(resolveSetting(mb, { db: "999", env: "2" }, true)).toBe(2);
    expect(resolveSetting(mb, { db: "", env: "" }, true)).toBe(defaultValue(mb, true));
  });
});

describe("getToolConfig", () => {
  afterEach(async () => {
    await db.toolSetting.deleteMany({ where: { tool: "pdf-to-word" } });
    delete process.env.PDF_TO_WORD_MAX_FILE_MB;
  });

  it("uses the value saved by the Super Admin before the environment", async () => {
    process.env.PDF_TO_WORD_MAX_FILE_MB = "30";
    expect((await getToolConfig("pdf-to-word")).PDF_TO_WORD_MAX_FILE_MB).toBe(30);
    await setToolSetting("pdf-to-word", "PDF_TO_WORD_MAX_FILE_MB", "15");
    await setToolSetting("pdf-to-word", "PDF_TO_WORD_ENABLE_OCR", "false");
    const config = await getToolConfig("pdf-to-word");
    expect(config.PDF_TO_WORD_MAX_FILE_MB).toBe(15);
    expect(config.PDF_TO_WORD_ENABLE_OCR).toBe(false);
  });
});
