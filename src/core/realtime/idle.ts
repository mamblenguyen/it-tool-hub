/** Khi nào nên đóng luồng realtime của một trận: còn mở thì máy chủ còn hỏi database, database không được nghỉ. */
const MINUTE = 60_000;
export const ENDED_QUIET_MS = 2 * MINUTE;
export const WAITING_HIDDEN_MS = 10 * MINUTE;
export const IDLE_QUIET_MS = 30 * MINUTE;

/** `quietMs`: đã bao lâu trận không có gì mới và người chơi không chạm vào trang. */
export function shouldPause(status: string | undefined, hidden: boolean, quietMs: number) {
  if (status === "FINISHED" || status === "ABANDONED") return hidden || quietMs >= ENDED_QUIET_MS;
  // đang đấu mà chỉ chuyển tab thì vẫn giữ kết nối, kẻo đối thủ được xử thắng
  if (status === "WAITING" && hidden && quietMs >= WAITING_HIDDEN_MS) return true;
  return quietMs >= IDLE_QUIET_MS;
}
