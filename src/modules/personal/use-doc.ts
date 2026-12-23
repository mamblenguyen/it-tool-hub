"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { createSyncedStore } from "@/core/synced-store";
import { fitsLimit, parseList } from "./logic";

/** Một danh sách lưu theo tài khoản. Quay lại tab thì đọc lại máy chủ để thấy thay đổi làm trên thiết bị khác. */
export function useDoc<T>(store: ReturnType<typeof createSyncedStore>, field: string, valid: (v: T) => boolean, userId: string, saved: string | null) {
  const router = useRouter();
  const raw = useSyncExternalStore(store.subscribe, store.read, () => saved ?? "");
  const sync = useSyncExternalStore(store.subscribe, store.status, () => "idle" as const);
  const [full, setFull] = useState(false);
  useEffect(() => store.init(userId, saved), [store, userId, saved]);
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [router]);
  const list = useMemo(() => parseList<T>(raw || saved || "", field, valid), [raw, saved, field, valid]);

  const write = (next: T[]) => {
    const json = JSON.stringify({ [field]: next, updatedAt: new Date().toISOString() });
    if (!fitsLimit(json)) {
      setFull(true);
      return false;
    }
    setFull(false);
    store.write(json);
    return true;
  };
  const problem = full ? "Đã đầy dung lượng, hãy xóa bớt trước khi thêm." : sync === "offline" ? "Chưa lưu được lên tài khoản; dữ liệu đang giữ trên máy này." : "";
  return { list, write, problem };
}
