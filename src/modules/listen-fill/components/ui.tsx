/** Thành phần giao diện nhỏ dùng chung của Nghe & điền từ. */
import { LANGUAGES, type LanguageCode } from "../types/lesson";

const LEVEL_TONE: Record<string, string> = {
  A1: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  A2: "bg-lime-100 text-lime-800 dark:bg-lime-950 dark:text-lime-300",
  B1: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  B2: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300",
  C1: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  C2: "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950 dark:text-fuchsia-300",
};

export function LevelBadge({ level }: { level: string }) {
  return <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${LEVEL_TONE[level] ?? "bg-muted"}`}>{level}</span>;
}

export function LanguageBadge({ language }: { language: string }) {
  const info = LANGUAGES[language as LanguageCode];
  return (
    <span className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium">
      <span aria-hidden>{info?.flag ?? "🌐"}</span>
      {info?.label ?? language}
    </span>
  );
}

export const formatSeconds = (s?: number) => (s === undefined ? "—" : s < 60 ? `${Math.round(s)} giây` : `${Math.floor(s / 60)} phút ${Math.round(s % 60)} giây`);

export function Spinner({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
      {label}
    </div>
  );
}
