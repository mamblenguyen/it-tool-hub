import { BoardView, type BoardMode } from "@/modules/tasks/components/board-view";

export const metadata = { title: "Danh sách công việc" };

const MODES: BoardMode[] = ["kanban", "list", "timeline"];

export default async function BoardPage({ searchParams }: { searchParams: Promise<{ view?: string; new?: string; edit?: string; project?: string }> }) {
  const sp = await searchParams;
  const view = MODES.includes(sp.view as BoardMode) ? (sp.view as BoardMode) : undefined;
  return <BoardView initialView={view} newNonce={sp.new} editId={sp.edit} initialProject={sp.project} key={sp.project ?? "all"} />;
}
