import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireToolPage } from "@/core/auth/session";
import { configNumber, getToolConfig } from "@/core/tool-settings";
import { StudioApp } from "@/modules/listen-fill/components/studio/StudioApp";

export const metadata: Metadata = { title: "Quản lý nội dung" };

export default async function ListenFillStudioPage() {
  // Kiểm tra quyền ở server: chỉ vai trò "Biên tập nội dung" (và Super Admin) vào được.
  const { role } = await requireToolPage("listen-fill", "/listen-fill/studio");
  if (role !== "EDITOR") redirect("/listen-fill?denied=studio");
  return <StudioApp maxAudioMb={configNumber(await getToolConfig("listen-fill"), "LISTEN_FILL_MAX_AUDIO_MB")} />;
}
