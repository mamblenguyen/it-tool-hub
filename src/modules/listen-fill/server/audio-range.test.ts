import { describe, expect, it } from "vitest";
import { MAX_CHUNK, resolveAudioRange } from "./audio-range";

describe("resolveAudioRange", () => {
  it("serves a small file whole when no Range is asked", () => {
    expect(resolveAudioRange(null, 1000)).toEqual({ status: 200, start: 0, end: 999 });
  });
  it("serves an empty file as an empty 200", () => {
    expect(resolveAudioRange(null, 0)).toEqual({ status: 200, start: 0, end: -1 });
  });
  it("returns only the requested bytes", () => {
    expect(resolveAudioRange("bytes=100-199", 1000)).toEqual({ status: 206, start: 100, end: 199 });
    expect(resolveAudioRange("bytes=900-", 1000)).toEqual({ status: 206, start: 900, end: 999 });
    expect(resolveAudioRange("bytes=0-0", 1000)).toEqual({ status: 206, start: 0, end: 0 });
  });
  it("supports a suffix range (last N bytes)", () => {
    expect(resolveAudioRange("bytes=-500", 1000)).toEqual({ status: 206, start: 500, end: 999 });
    expect(resolveAudioRange("bytes=-5000", 1000)).toEqual({ status: 206, start: 0, end: 999 });
  });
  it("clamps the end to the file", () => {
    expect(resolveAudioRange("bytes=900-5000", 1000)).toEqual({ status: 206, start: 900, end: 999 });
  });
  it("rejects ranges outside the file", () => {
    expect(resolveAudioRange("bytes=1000-1100", 1000)).toEqual({ status: 416 });
    expect(resolveAudioRange("bytes=500-100", 1000)).toEqual({ status: 416 });
    expect(resolveAudioRange("bytes=0-10", 0)).toEqual({ status: 416 });
  });
  it("never returns more than one chunk, for a big file with or without Range", () => {
    const big = MAX_CHUNK * 3;
    expect(resolveAudioRange(null, big)).toEqual({ status: 206, start: 0, end: MAX_CHUNK - 1 });
    expect(resolveAudioRange("bytes=100-", big)).toEqual({ status: 206, start: 100, end: 100 + MAX_CHUNK - 1 });
    expect(resolveAudioRange("bytes=-100", big)).toEqual({ status: 206, start: big - 100, end: big - 1 });
  });
  it("treats a malformed header like no Range", () => {
    expect(resolveAudioRange("bytes=0-1,5-6", 1000)).toEqual({ status: 200, start: 0, end: 999 });
  });
});
