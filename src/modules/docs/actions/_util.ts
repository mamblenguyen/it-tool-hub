import "server-only";
import { revalidatePath } from "next/cache";
import { fail, type ActionResult } from "@/core/errors";

/** Runs a mutation body and converts thrown errors into a typed ActionResult. */
export async function run<T = undefined>(body: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await body() };
  } catch (e) {
    return fail(e);
  }
}

/** Public docs are cached (ISR); call after any content change so edits show up immediately. */
export function revalidatePublic() {
  revalidatePath("/docs", "layout");
  revalidatePath("/sitemap.xml");
  revalidatePath("/docs/manage", "layout");
}

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

export function bool(fd: FormData, key: string): boolean {
  return fd.get(key) === "on" || fd.get(key) === "true";
}

export function int(fd: FormData, key: string, fallback = 0): number {
  const n = Number.parseInt(str(fd, key), 10);
  return Number.isFinite(n) ? n : fallback;
}
