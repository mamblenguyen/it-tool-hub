import { db } from "@/core/db";

/** Đọc `length` byte của file audio bắt đầu từ `start` (tính từ 0), cắt ngay ở Postgres nên chỉ đoạn đó đi qua mạng. */
export async function readAudioSlice(id: string, start: number, length: number): Promise<Uint8Array<ArrayBuffer> | null> {
  // substring của bytea đếm từ 1
  const rows = await db.$queryRaw<{ chunk: Uint8Array }[]>`SELECT substring("data" from ${start + 1}::int for ${length}::int) AS chunk FROM "ListenAudio" WHERE "id" = ${id}`;
  return rows[0] ? new Uint8Array(rows[0].chunk) : null;
}
