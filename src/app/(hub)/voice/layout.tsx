import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { configString, getToolConfig } from "@/core/tool-settings";
import { VoiceApp } from "@/modules/voice/components/voice-app";

export const metadata: Metadata = { title: { default: "Giọng nói", template: "%s · Giọng nói" }, robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * VoiceApp nằm ở layout (không phải page) nên khi chuyển giữa /voice và /voice/stt, cả hai bảng vẫn được giữ:
 * mô hình đã tải, kết quả, bản ghi âm không bị mất. Hai page con chỉ để có URL và tiêu đề riêng.
 */
export default async function VoiceLayout({ children }: { children: React.ReactNode }) {
  await requireToolPage("voice", "/voice");
  const language = configString(await getToolConfig("voice"), "VOICE_DEFAULT_LANGUAGE");
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 md:px-8">
      <VoiceApp sttLanguage={language === "en-US" ? "english" : "vietnamese"} />
      {children}
    </main>
  );
}
