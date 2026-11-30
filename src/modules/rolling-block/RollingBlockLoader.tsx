"use client";
import dynamic from "next/dynamic";
const RollingBlockGame = dynamic(() => import("./RollingBlockGame").then((m) => m.RollingBlockGame), { ssr: false, loading: () => <div style={{ minHeight: 600, display: "grid", placeItems: "center", color: "#67e8f9" }}>Đang dựng thế giới khối…</div> });
export function RollingBlockLoader({ userId }: { userId: string }) { return <RollingBlockGame userId={userId} />; }
