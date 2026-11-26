import { loadSnapshot } from "@/modules/autopilot/service";
import { AutopilotBoard } from "@/modules/autopilot/components/autopilot-board";

export default async function AutopilotPage() {
  const snapshot = await loadSnapshot();
  return (
    <main className="mx-auto max-w-5xl px-4 py-6 md:px-8">
      <AutopilotBoard initial={snapshot} />
    </main>
  );
}
