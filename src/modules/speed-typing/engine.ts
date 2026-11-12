/**
 * Bộ máy tính điểm của Speed Typing (thuần tính toán, test được).
 *
 * Một vị trí chỉ được CHỐT đúng/sai khi người gõ đã đi qua nó; lỗi đã chốt vẫn được tính dù sau đó
 * xoá đi gõ lại — giống các bài test gõ phím chuẩn.
 * - "char" (English, Code): chốt ngay khi gõ sang ký tự kế tiếp.
 * - "word" (tiếng Việt): chốt khi gõ xong cả từ (đã gõ dấu cách), vì bộ gõ Unikey/EVKey (Telex, VNI) cho phép
 *   thêm dấu thanh ở cuối từ: gõ "chaams" thì lúc gõ "m", chữ "â" chưa có dấu sắc — không được tính là sai.
 */

export type Sample = { second: number; wpm: number; raw: number; errors: number };

export type CommitMode = "char" | "word";

export type Session = {
  target: string;
  commitMode: CommitMode;
  typed: string;
  startedAt: number | null;
  /** Số vị trí đã chốt (người gõ đã đi qua) */
  committed: number;
  committedErrors: number;
  /** Vị trí xa nhất đã chốt — lùi về rồi gõ lại không bị đếm lần nữa */
  maxCommitted: number;
  /** Phím (ký tự đích) hay gõ sai */
  missedKeys: Record<string, number>;
  samples: Sample[];
  /** Lỗi chốt được trong giây hiện tại (cho biểu đồ) */
  errorsThisSecond: number;
  /** Đã gõ xong bài */
  complete: boolean;
};

export function createSession(target: string, commitMode: CommitMode = "char"): Session {
  return { target, commitMode, typed: "", startedAt: null, committed: 0, committedErrors: 0, maxCommitted: 0, missedKeys: {}, samples: [], errorsThisSecond: 0, complete: false };
}

/** So sánh theo ký tự đã chuẩn hoá Unicode (bộ gõ có thể sinh dấu tổ hợp). */
export const normalize = (text: string) => text.normalize("NFC");

function commit(session: Session, upTo: number): Session {
  if (upTo <= session.maxCommitted) return session;
  let committed = session.committed;
  let errors = session.committedErrors;
  let errorsThisSecond = session.errorsThisSecond;
  const missedKeys = { ...session.missedKeys };
  for (let i = session.maxCommitted; i < upTo; i += 1) {
    committed += 1;
    if (session.typed[i] !== session.target[i]) {
      errors += 1;
      errorsThisSecond += 1;
      const key = session.target[i] === " " ? "␣" : session.target[i] ?? "";
      if (key) missedKeys[key] = (missedKeys[key] ?? 0) + 1;
    }
  }
  return { ...session, committed, committedErrors: errors, maxCommitted: upTo, missedKeys, errorsThisSecond };
}

/** Cập nhật khi nội dung ô gõ thay đổi (gõ thêm, xoá, bộ gõ tiếng Việt ghép dấu…). */
export function updateTyped(session: Session, value: string, now: number): Session {
  const raw = normalize(value);
  const typed = raw.slice(0, session.target.length);
  const overflow = raw.length > session.target.length;
  if (typed === session.typed && !overflow) return session;
  let next: Session = { ...session, typed, startedAt: session.startedAt ?? (typed.length > 0 ? now : null) };
  // "char": vị trí đứng trước con trỏ ít nhất 1 ký tự thì đã chốt. "word": chốt tới hết dấu cách cuối cùng đã gõ.
  next = commit(next, session.commitMode === "word" ? typed.lastIndexOf(" ") + 1 : Math.max(0, typed.length - 1));
  // Xong bài: gõ đúng hoàn toàn, hoặc gõ thêm (dấu cách/Enter) sau ký tự cuối để nộp.
  // Chế độ "char" đủ ký tự là xong; chế độ "word" (tiếng Việt) phải chờ vì có thể còn thêm dấu thanh ở từ cuối.
  const complete = typed === session.target || overflow || (session.commitMode === "char" && typed.length === session.target.length);
  if (complete) next = commit(next, typed.length);
  return { ...next, complete };
}

/** Chốt mọi vị trí đã gõ (khi hết giờ). */
export function finalize(session: Session): Session {
  return commit(session, session.typed.length);
}

export function correctChars(session: Pick<Session, "typed" | "target">): number {
  let correct = 0;
  for (let i = 0; i < session.typed.length; i += 1) if (session.typed[i] === session.target[i]) correct += 1;
  return correct;
}

export type Stats = {
  /** WPM tính trên ký tự đúng (5 ký tự = 1 từ) */
  wpm: number;
  /** WPM thô: mọi ký tự đã gõ, kể cả sai */
  raw: number;
  /** Ký tự đúng mỗi phút */
  cpm: number;
  /** Độ chính xác theo lần gõ (%), lỗi đã sửa vẫn bị tính */
  accuracy: number;
  correct: number;
  typed: number;
  errors: number;
  seconds: number;
};

export function computeStats(session: Session, now: number): Stats {
  const seconds = session.startedAt !== null ? Math.max(0, (now - session.startedAt) / 1000) : 0;
  const minutes = Math.max(seconds, 1) / 60;
  const correct = correctChars(session);
  const accuracy = session.committed === 0 ? 100 : Math.max(0, ((session.committed - session.committedErrors) / session.committed) * 100);
  return {
    wpm: seconds > 0 ? correct / 5 / minutes : 0,
    raw: seconds > 0 ? session.typed.length / 5 / minutes : 0,
    cpm: seconds > 0 ? correct / minutes : 0,
    accuracy,
    correct,
    typed: session.typed.length,
    errors: session.committedErrors,
    seconds,
  };
}

/** Ghi mẫu theo từng giây để vẽ biểu đồ. */
export function recordSample(session: Session, now: number): Session {
  if (session.startedAt === null) return session;
  const second = Math.floor((now - session.startedAt) / 1000);
  if (second < 1 || session.samples.some((s) => s.second === second)) return session;
  const stats = computeStats(session, now);
  return {
    ...session,
    samples: [...session.samples, { second, wpm: Math.round(stats.wpm), raw: Math.round(stats.raw), errors: session.errorsThisSecond }],
    errorsThisSecond: 0,
  };
}

/** Độ đều tay (0–100%): càng cao nếu tốc độ từng giây càng ổn định. */
export function consistency(samples: Sample[]): number {
  const values = samples.map((s) => s.raw).filter((v) => v > 0);
  if (values.length < 2) return 100;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const sd = Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length);
  return Math.max(0, Math.min(100, 100 * (1 - sd / mean)));
}

/** Vị trí của "bóng" chạy đúng tốc độ mục tiêu (ký tự). */
export const pacePosition = (targetWpm: number, seconds: number) => Math.floor(((targetWpm * 5) / 60) * seconds);
