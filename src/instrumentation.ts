/**
 * Chạy một lần khi máy chủ Next khởi động. Trên VPS (một tiến trình chạy liên tục) tự quét lời nhắc mỗi phút.
 * Trên Vercel (serverless) không có tiến trình nền nên bỏ qua.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL || process.env.NODE_ENV !== "production") return;
  const { dispatchReminders } = await import("@/modules/reminders/dispatch");
  const { logger } = await import("@/core/logger");
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await dispatchReminders();
    } catch (e) {
      logger.warn("reminder scan failed", { error: e });
    } finally {
      running = false;
    }
  }, 60_000).unref();
}
