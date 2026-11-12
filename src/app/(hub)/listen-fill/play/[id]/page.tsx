import type { Metadata } from "next";
import { LessonPlayerPage } from "@/modules/listen-fill/components/LessonPlayerPage";

export const metadata: Metadata = { title: "Luyện nghe" };

export default async function ListenFillPlayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ draft?: string }> }) {
  const [{ id }, { draft }] = await Promise.all([params, searchParams]);
  return <LessonPlayerPage id={decodeURIComponent(id)} draft={draft === "1"} />;
}
