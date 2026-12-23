"use client";

import { useRef } from "react";
import Link from "@/components/link";
import { usePathname, useRouter } from "next/navigation";
import { AudioLines, Mic, ShieldCheck } from "lucide-react";
import { cn } from "@/core/utils";
import { TtsPanel } from "./tts-panel";
import { SttPanel, type SttHandle } from "./stt-panel";

const TABS = [
  { href: "/voice", label: "Đọc văn bản", hint: "Văn bản → giọng nói", icon: AudioLines },
  { href: "/voice/stt", label: "Nhận dạng giọng nói", hint: "Giọng nói → văn bản", icon: Mic },
] as const;

export function VoiceApp({ sttLanguage }: { sttLanguage?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const tab = pathname.startsWith("/voice/stt") ? "stt" : "tts";
  const stt = useRef<SttHandle>(null);
  // "Kiểm tra bằng nhận dạng": đưa âm thanh vừa tạo sang tab nhận dạng và đối chiếu với văn bản gốc
  const check = (audio: Blob, originalText: string) => {
    router.push("/voice/stt");
    stt.current?.check(audio, originalText);
  };
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
            <AudioLines className="size-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Giọng nói tiếng Việt</h1>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" /> Xử lý ngay trên máy của bạn — dữ liệu không rời trình duyệt
            </p>
          </div>
        </div>
        <nav className="flex gap-1 rounded-xl border bg-muted/50 p-1" aria-label="Chế độ">
          {TABS.map(({ href, label, hint, icon: Icon }) => {
            const on = (href === "/voice/stt") === (tab === "stt");
            return (
              <Link
                key={href}
                href={href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm transition",
                  on ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className={cn("size-4", on && "text-emerald-600 dark:text-emerald-400")} />
                {label}
                <span className="hidden text-xs text-muted-foreground xl:inline">· {hint}</span>
              </Link>
            );
          })}
        </nav>
      </header>
      {/* both panels stay mounted so switching tabs keeps results and the loaded model */}
      <div className={tab === "tts" ? "" : "hidden"}><TtsPanel onCheck={check} /></div>
      <div className={tab === "stt" ? "" : "hidden"}><SttPanel ref={stt} defaultLanguage={sttLanguage} /></div>
    </div>
  );
}
