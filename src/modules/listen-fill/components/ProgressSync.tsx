"use client";

import { useEffect } from "react";
import { initProgress } from "../services/progress";

/** Nạp tiến độ của tài khoản (từ server) vào kho dữ liệu dùng chung cho mọi trang Nghe & điền từ. */
export function ProgressSync({ userId, saved }: { userId: string; saved: string | null }) {
  useEffect(() => initProgress(userId, saved), [userId, saved]);
  return null;
}
