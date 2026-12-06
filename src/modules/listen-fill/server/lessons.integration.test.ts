import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/core/db";
import { getUserToolData, isUserDataKey, putUserToolData } from "@/core/user-data";
import { readAudioSlice } from "@/modules/listen-fill/server/audio-slice";
import { getDbLesson, listDbSummaries, publishLesson, sniffAudio, unpublishLesson } from "@/modules/listen-fill/server/lessons";
import { SCHEMA_VERSION, type Lesson } from "@/modules/listen-fill/types/lesson";

const tag = `lf${Date.now().toString(36)}`;
let userId = "";

const lesson = (over: Partial<Lesson> = {}): Lesson => ({
  schemaVersion: SCHEMA_VERSION,
  id: `${tag}-001`,
  title: "Ordering coffee",
  description: "A short dialogue at a café.",
  language: "en",
  locale: "en-US",
  level: "A2",
  category: "Food",
  tags: ["coffee"],
  status: "draft",
  transcript: "Can I have a latte, please?",
  vocabulary: [],
  audio: { mode: "auto", ttsEnabled: true, ttsRate: 1 },
  questions: [{ id: `${tag}-q1`, type: "missing-word", text: "Can I have a latte, please?", sentence: "Can I have a ____, please?", answer: "latte", acceptedAnswers: ["latte"], points: 10 }],
  ...over,
});

// smallest data that sniffAudio accepts as MP3 (ID3 header)
const MP3 = Buffer.concat([Buffer.from("ID3"), Buffer.alloc(64, 1)]);

beforeAll(async () => {
  userId = (await db.user.create({ data: { email: `${tag}@test.local`, name: "LF", passwordHash: "x" } })).id;
});

afterAll(async () => {
  await db.listenLesson.deleteMany({ where: { id: { startsWith: tag } } });
  await db.listenAudio.deleteMany({ where: { uploadedById: userId } });
  await db.user.delete({ where: { id: userId } }).catch(() => {});
  await db.$disconnect();
});

describe("listen-fill publishing", () => {
  it("recognises audio by content, not by name", () => {
    expect(sniffAudio(MP3)).toBe("audio/mpeg");
    expect(sniffAudio(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WAVE"), Buffer.alloc(8)]))).toBe("audio/wav");
    expect(sniffAudio(Buffer.from("<html><script>alert(1)</script></html>"))).toBeNull();
  });

  it("publishes a lesson with its audio, replaces the audio on republish and removes orphaned files", async () => {
    const first = await publishLesson(lesson(), { data: MP3, mime: "audio/mpeg" }, userId);
    expect(first.status).toBe("published");
    expect(first.audio.src).toMatch(/^\/api\/listen-fill\/audio\//);
    expect((await listDbSummaries()).find((s) => s.id === first.id)).toMatchObject({ file: "db", hasMp3: true, questionCount: 1 });

    const firstAudio = first.audio.src!.split("/").pop()!;
    // republish without a new file keeps the audio
    const kept = await publishLesson({ ...first, title: "Ordering coffee (v2)" }, null, userId);
    expect(kept.audio.src).toBe(first.audio.src);
    expect((await getDbLesson(first.id))?.title).toBe("Ordering coffee (v2)");
    // a new file replaces the old one, which is deleted
    const replaced = await publishLesson(kept, { data: MP3, mime: "audio/mpeg" }, userId);
    expect(replaced.audio.src).not.toBe(first.audio.src);
    expect(await db.listenAudio.findUnique({ where: { id: firstAudio } })).toBeNull();

    await unpublishLesson(first.id);
    expect(await getDbLesson(first.id)).toBeNull();
    expect(await db.listenAudio.count({ where: { uploadedById: userId } })).toBe(0);
  });

  it("rejects invalid lessons and drafts whose audio stayed in the browser", async () => {
    await expect(publishLesson({ ...lesson(), questions: [] }, null, userId)).rejects.toThrow(/chưa hợp lệ/);
    await expect(publishLesson(lesson({ id: `${tag}-002`, audio: { mode: "mp3", src: "idb:abc", ttsEnabled: false } }), null, userId)).rejects.toThrow(/Thiếu file audio/);
    await expect(unpublishLesson(`${tag}-missing`)).rejects.toThrow(/không có trên website/);
  });
});

describe("per-account game data", () => {
  it("only allows declared keys and stores JSON per user / tool / key", async () => {
    expect(isUserDataKey("speed-typing", "progress")).toBe(true);
    expect(isUserDataKey("speed-typing", "anything")).toBe(false);
    expect(isUserDataKey("docs", "progress")).toBe(false);

    expect(await getUserToolData(userId, "speed-typing", "progress")).toBeNull();
    await putUserToolData(userId, "speed-typing", "progress", { unlocked: 3, updatedAt: "2026-11-12T00:00:00.000Z" });
    await putUserToolData(userId, "speed-typing", "progress", { unlocked: 4, updatedAt: "2026-11-13T00:00:00.000Z" });
    expect(JSON.parse((await getUserToolData(userId, "speed-typing", "progress"))!)).toMatchObject({ unlocked: 4 });
    expect(await getUserToolData(userId, "listen-fill", "progress")).toBeNull();
  });

  it("reads just a byte range of an audio file from the database", async () => {
    const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
    const saved = await db.listenAudio.create({ data: { mime: "audio/mpeg", size: bytes.length, data: bytes, uploadedById: userId }, select: { id: true } });
    try {
      expect(Array.from((await readAudioSlice(saved.id, 0, 4))!)).toEqual([0, 1, 2, 3]);
      expect(Array.from((await readAudioSlice(saved.id, 250, 4))!)).toEqual([250, 0, 1, 2]);
      expect((await readAudioSlice(saved.id, 990, 10))!.length).toBe(10);
      expect((await readAudioSlice(saved.id, 0, 1000))!.length).toBe(1000);
      expect(await readAudioSlice("does-not-exist", 0, 10)).toBeNull();
    } finally {
      await db.listenAudio.delete({ where: { id: saved.id } });
    }
  });
});
