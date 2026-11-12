import { getCurrentUser } from "@/modules/docs/auth/session";
import { findSample, readSample } from "@/modules/docs/lib/import-samples";

// Download of the whitelisted sample files; signed-in staff only.
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  const sample = findSample((await params).file);
  if (!sample) return Response.json({ error: "Không tìm thấy file mẫu" }, { status: 404 });
  return new Response(await readSample(sample), {
    headers: {
      "Content-Type": `${sample.mime}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${sample.file}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
