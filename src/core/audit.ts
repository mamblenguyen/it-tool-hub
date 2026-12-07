import "server-only";
import { db, type Tx } from "@/core/db";
import { clientIp } from "@/core/auth/session";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Which tool an action belongs to, from its namespace ("task.update" → tasks).
 * Actions without a known prefix come from the Docs tool, which was the original owner of this log.
 */
const TOOL_BY_PREFIX: [string, string][] = [
  ["auth.", "hub"],
  ["user.", "hub"],
  ["access.", "hub"],
  ["session.", "hub"],
  ["billing.", "hub"],
  ["team.", "hub"],
  ["tool.", "hub"],
  ["task.", "tasks"],
  ["taskProject.", "tasks"],
  ["voice.", "voice"],
  ["autopilot.", "autopilot"],
  ["news.", "news"],
];

export function toolOfAction(action: string): string {
  return TOOL_BY_PREFIX.find(([p]) => action.startsWith(p))?.[1] ?? "docs";
}

export async function audit(
  userId: string | null,
  action: string,
  entityType: string,
  entityId?: string | null,
  meta?: Prisma.InputJsonValue,
  client: Tx | typeof db = db,
) {
  let ip: string | null = null;
  try {
    ip = await clientIp();
  } catch {
    // outside a request scope (seed / scripts)
  }
  await client.auditLog.create({ data: { userId, tool: toolOfAction(action), action, entityType, entityId, meta, ip } });
}
