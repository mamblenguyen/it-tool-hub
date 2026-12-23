/**
 * Bộ phát sự kiện và theo dõi ai đang kết nối, trong bộ nhớ của tiến trình (VPS chạy một tiến trình).
 * Chạy nhiều tiến trình (Vercel) thì luồng SSE vẫn tự hỏi lại phiên bản trong database (xem stream.ts).
 */
type Listener = () => void;
type Seat = { count: number; lastSeen: number };
type State = { listeners: Map<string, Set<Listener>>; seats: Map<string, Seat>; bootAt: number };

const g = globalThis as unknown as { __realtime?: State };
const state: State = (g.__realtime ??= { listeners: new Map(), seats: new Map(), bootAt: Date.now() });

/** Mất kết nối ngắn hơn mức này (tải lại trang, đổi mạng) vẫn coi là đang online. */
export const OFFLINE_GRACE_MS = 4_000;
/** Đối thủ rời trận quá lâu thì người còn lại được xử thắng. */
export const AWAY_WIN_MS = 120_000;

const seatKey = (topic: string, userId: string) => `${topic}|${userId}`;

export function publish(topic: string) {
  for (const listener of state.listeners.get(topic) ?? []) listener();
}

export function subscribe(topic: string, listener: Listener) {
  const set = state.listeners.get(topic) ?? new Set<Listener>();
  set.add(listener);
  state.listeners.set(topic, set);
  return () => {
    set.delete(listener);
    if (!set.size) state.listeners.delete(topic);
  };
}

export function connect(topic: string, userId: string) {
  const key = seatKey(topic, userId);
  const seat = state.seats.get(key) ?? { count: 0, lastSeen: Date.now() };
  seat.count++;
  state.seats.set(key, seat);
  publish(topic);
  let open = true;
  return () => {
    if (!open) return;
    open = false;
    seat.count--;
    seat.lastSeen = Date.now();
    if (!seat.count) setTimeout(() => publish(topic), OFFLINE_GRACE_MS + 100).unref?.();
  };
}

export const connectionsOf = (topic: string, userId: string) => state.seats.get(seatKey(topic, userId))?.count ?? 0;

/** `claimAt`: mốc (giờ máy chủ) được xử thắng nếu người này vẫn chưa quay lại; null khi đang online. */
export function presence(topic: string, userId: string, now = Date.now()) {
  // Vercel chạy nhiều tiến trình: đối thủ có thể nối vào tiến trình khác, nên không kết luận là vắng mặt
  if (process.env.VERCEL) return null;
  const seat = state.seats.get(seatKey(topic, userId));
  const lastSeen = seat?.lastSeen ?? state.bootAt;
  const online = !!seat && (seat.count > 0 || now - lastSeen < OFFLINE_GRACE_MS);
  return { online, claimAt: online ? null : lastSeen + AWAY_WIN_MS };
}
