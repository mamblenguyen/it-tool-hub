import type { Metadata } from "next";

export const metadata: Metadata = { title: "Lịch sử thay đổi" };

export default function HistoryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
