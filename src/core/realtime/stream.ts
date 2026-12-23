import "server-only";
import { connect, connectionsOf, presence, subscribe } from "./hub";
import { AppError } from "@/core/errors";

export type Snapshot = { match: { version: number }; opponentId: string | null; /** mốc hết giờ của lượt đang đi */ deadline?: number | null };
export type LivePayload<T = unknown> = { match: T; serverNow: number; opponent: { online: boolean; claimAt: number | null } | null };

type Options = {
  req: Request;
  topic: string;
  userId: string;
  /** Trạng thái người này được phép thấy; được phép chốt ván hết giờ trước khi trả. */
  snapshot: () => Promise<Snapshot>;
  /** Câu hỏi rẻ để bắt thay đổi đến từ tiến trình khác. */
  version: () => Promise<number>;
};

const CHECK_MS = 2_000;
const HEARTBEAT_MS = 15_000;
const MAX_STREAMS_PER_PLAYER = 6;

const g = globalThis as unknown as { __streams?: Set<() => void> };
if (!g.__streams) {
  const open = (g.__streams = new Set<() => void>());
  // khởi động lại dịch vụ: đóng các luồng đang mở, trình duyệt tự nối lại bản mới
  process.once("SIGTERM", () => open.forEach((close) => close()));
}

/** Server-Sent Events: đẩy trạng thái trận ngay khi có thay đổi. */
export async function matchStream({ req, topic, userId, snapshot, version }: Options): Promise<Response> {
  if (connectionsOf(topic, userId) >= MAX_STREAMS_PER_PLAYER) throw new AppError("RATE_LIMITED", "Trận này đang mở ở quá nhiều tab");
  await snapshot(); // lỗi quyền / không tìm thấy phải thành mã HTTP, trước khi mở luồng

  let close = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      let closed = false;
      let last = "";
      let seenVersion = -1;
      let seenOnline: boolean | null = null;
      let opponentId: string | null = null;
      let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
      let queue = Promise.resolve();

      const write = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          close();
        }
      };
      // nối đuôi nhau để bản cũ không bao giờ được gửi sau bản mới
      const push = () => {
        queue = queue.then(async () => {
          if (closed) return;
          const snap = await snapshot();
          seenVersion = snap.match.version;
          opponentId = snap.opponentId;
          const opponent = opponentId ? presence(topic, opponentId) : null;
          seenOnline = opponent?.online ?? null;
          clearTimeout(deadlineTimer);
          if (snap.deadline) deadlineTimer = setTimeout(push, Math.max(0, snap.deadline - Date.now()) + 50);
          const key = JSON.stringify([snap.match, opponent]);
          if (key === last) return;
          last = key;
          write(`data: ${JSON.stringify({ match: snap.match, opponent, serverNow: Date.now() } satisfies LivePayload)}\n\n`);
        }).catch((error) => {
          console.error("match stream", error);
          close(); // trình duyệt tự nối lại
        });
      };

      const unsubscribe = subscribe(topic, push);
      const disconnect = connect(topic, userId);
      const check = setInterval(async () => {
        try {
          const online = opponentId ? (presence(topic, opponentId)?.online ?? null) : null;
          if (online !== seenOnline || (await version()) !== seenVersion) push();
        } catch (error) {
          console.error("match stream check", error);
        }
      }, CHECK_MS);
      const heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_MS);

      close = () => {
        if (closed) return;
        closed = true;
        clearInterval(check);
        clearInterval(heartbeat);
        clearTimeout(deadlineTimer);
        unsubscribe();
        disconnect();
        g.__streams!.delete(close);
        try {
          controller.close();
        } catch {
          /* đã đóng */
        }
      };
      g.__streams!.add(close);
      req.signal.addEventListener("abort", close);
      write("retry: 1500\n\n");
      push();
    },
    cancel() {
      close();
    },
  });

  return new Response(body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "private, no-cache, no-store, no-transform", "X-Accel-Buffering": "no" } });
}
