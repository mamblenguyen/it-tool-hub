// Kho dữ liệu của trò chơi: database (theo tài khoản) là nguồn chính, localStorage chỉ là bản đệm để chơi tiếp được khi
// mất mạng. Dùng với useSyncExternalStore (subscribe / read), đọc được trên server (trả về "").
//
// - Bản đệm tách theo tài khoản (`<storageKey>:<userId>`) để nhiều người dùng chung một trình duyệt không lẫn dữ liệu.
// - Khi mở trò chơi: lấy bản mới hơn (theo trường `updatedAt`) giữa server và bản đệm; bản đệm cũ chưa tách theo tài
//   khoản (trước khi có tính năng này) được chuyển lên tài khoản đang đăng nhập một lần rồi xoá khỏi trình duyệt.
// - Mỗi lần ghi: lưu bản đệm ngay, gửi lên server sau 1 giây (gộp nhiều lần ghi liên tiếp). Gửi lỗi thì lần mở sau tự gửi lại.
import { saveUserToolData } from "@/core/actions/user-data";

type Options = { tool: string; key: string; storageKey: string };
export type SyncStatus = "idle" | "saving" | "saved" | "offline";

const stamp = (raw: string | null | undefined) => {
  if (!raw) return -1;
  try {
    const t = Date.parse((JSON.parse(raw) as { updatedAt?: string }).updatedAt ?? "");
    return Number.isFinite(t) ? t : 0;
  } catch {
    return -1;
  }
};

export function createSyncedStore({ tool, key, storageKey }: Options) {
  let userKey = "";
  let memory = "";
  let status: SyncStatus = "idle";
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());

  const getItem = (k: string) => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  };
  const setItem = (k: string, v: string) => {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      // trình duyệt chặn lưu trữ: chỉ giữ trong bộ nhớ, server vẫn lưu
    }
  };

  const push = (raw: string) => {
    if (timer) clearTimeout(timer);
    status = "saving";
    timer = setTimeout(async () => {
      timer = null;
      try {
        const result = await saveUserToolData(tool, key, raw);
        status = result.ok ? "saved" : "offline";
      } catch {
        status = "offline";
      }
      notify();
    }, 1000);
  };

  return {
    subscribe(callback: () => void) {
      listeners.add(callback);
      const onStorage = (e: StorageEvent) => {
        if (e.key === userKey) callback();
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(callback);
        window.removeEventListener("storage", onStorage);
      };
    },
    read(): string {
      if (!userKey) return memory;
      return getItem(userKey) ?? memory;
    },
    status: () => status,
    /** Gọi một lần khi trò chơi mở, với dữ liệu server trả về cho tài khoản hiện tại. */
    init(userId: string, serverRaw: string | null) {
      userKey = `${storageKey}:${userId}`;
      const legacy = getItem(storageKey);
      const local = getItem(userKey) ?? legacy;
      const chosen = stamp(local) > stamp(serverRaw) ? local : (serverRaw ?? local);
      memory = chosen ?? "";
      if (chosen) setItem(userKey, chosen);
      if (legacy !== null) {
        try {
          window.localStorage.removeItem(storageKey);
        } catch {
          // bỏ qua
        }
      }
      if (chosen && chosen !== serverRaw) push(chosen); // bản đệm mới hơn / dữ liệu cũ của trình duyệt → lưu lên tài khoản
      notify();
    },
    /** Ghi dữ liệu mới (JSON có `updatedAt`). */
    write(raw: string) {
      memory = raw;
      if (userKey) setItem(userKey, raw);
      push(raw);
      notify();
    },
  };
}
