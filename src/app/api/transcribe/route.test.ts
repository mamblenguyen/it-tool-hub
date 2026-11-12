import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

describe("transcribe route", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.AUDIO_PROVIDER = "openai";
    process.env.AUDIO_API_KEY = "test-key";
    process.env.AUDIO_API_URL = "https://api.openai.com/v1";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ text: "Xin chào" }),
      }),
    );
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("calls the configured transcription endpoint and returns the provider transcript", async () => {
    const file = new File(["audio-bytes"], "sample.wav", { type: "audio/wav" });
    const formData = new FormData();
    formData.append("file", file);
    formData.append("language", "vi-VN");

    const response = await POST(new Request("http://localhost/api/transcribe", {
      method: "POST",
      body: formData,
    }));

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.openai.com/v1/audio/transcriptions",
      expect.objectContaining({
        method: "POST",
      }),
    );

    await expect(response.json()).resolves.toMatchObject({
      status: "ok",
      transcript: "Xin chào",
    });
  });
});
