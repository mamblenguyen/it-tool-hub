"use client";

import { ChevronRight } from "lucide-react";
import { ImportForm } from "@/modules/docs/components/admin/import-form";

/** Collapsible "import into this group" panel shown under a group header. */
export function GroupImport({ versionId, groupId, maxBytes }: { versionId: string; groupId: string; maxBytes: number }) {
  return (
    <details className="group/import border-b bg-muted/20">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-sm text-primary hover:underline [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3.5 transition-transform group-open/import:rotate-90" /> Import endpoint vào nhóm này
      </summary>
      <div className="px-3 pb-3">
        <ImportForm versionId={versionId} groupId={groupId} maxBytes={maxBytes} />
      </div>
    </details>
  );
}
