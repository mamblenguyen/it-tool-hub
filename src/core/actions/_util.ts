import "server-only";
import { fail, type ActionResult } from "@/core/errors";

/** Runs a mutation body and converts thrown errors into a typed ActionResult. */
export async function run<T = undefined>(body: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await body() };
  } catch (e) {
    return fail(e);
  }
}

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}
