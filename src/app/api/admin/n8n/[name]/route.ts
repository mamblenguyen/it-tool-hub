import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/core/auth/session";
import { api } from "@/modules/blog/api";
import backup from "@/modules/automation/workflows/sao-luu.json";
import content from "@/modules/automation/workflows/viet-bai.json";

const FILES: Record<string, unknown> = { "sao-luu.json": backup, "viet-bai.json": content };

export const dynamic = "force-dynamic";

/** Tải file workflow để import vào n8n. */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  return api(async () => {
    await requireSuperAdmin();
    const name = (await params).name;
    if (!Object.hasOwn(FILES, name)) return new Response("Not found", { status: 404 });
    return NextResponse.json(FILES[name], { headers: { "Content-Disposition": `attachment; filename="${name}"` } });
  });
}
