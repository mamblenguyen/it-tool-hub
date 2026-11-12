import { describe, expect, it } from "vitest";
import { encodeWav, mergeWav, splitForSpeech } from "./audio";

const info = async (blob: Blob) => {
  const v = new DataView(await blob.arrayBuffer());
  return { rate: v.getUint32(24, true), samples: v.getUint32(40, true) / 2 };
};

describe("mergeWav", () => {
  it("joins parts with the same rate and inserts a pause", async () => {
    const a = encodeWav(new Int16Array(1000).fill(100), 16_000);
    const b = encodeWav(new Int16Array(500).fill(-100), 16_000);
    expect(await info(await mergeWav([a, b], 100))).toEqual({ rate: 16_000, samples: 1000 + 1600 + 500 });
  });

  it("resamples parts from voices with different sample rates to the highest one", async () => {
    const vi = encodeWav(new Int16Array(16_000), 16_000); // 1 s
    const en = encodeWav(new Int16Array(22_050), 22_050); // 1 s
    const out = await info(await mergeWav([vi, en], 0));
    expect(out.rate).toBe(22_050);
    expect(out.samples).toBe(22_050 * 2);
  });
});

describe("splitForSpeech", () => {
  it("splits on sentence ends and newlines", () => {
    expect(splitForSpeech("Xin chào. Please review this!\nCảm ơn")).toEqual(["Xin chào.", "Please review this!", "Cảm ơn"]);
  });
});
