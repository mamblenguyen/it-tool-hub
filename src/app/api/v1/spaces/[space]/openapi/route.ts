import { db } from "@/core/db";
import { canViewSpaceId } from "@/modules/docs/auth/access";
import { AppError } from "@/core/errors";
import { exportVersion, toYaml } from "@/modules/docs/services/openapi";

// REST endpoint: exports the OpenAPI document of a project the caller may read.
export async function GET(req: Request, { params }: { params: Promise<{ space: string }> }) {
  try {
    const { space: slug } = await params;
    const url = new URL(req.url);
    const label = url.searchParams.get("version");
    const format = url.searchParams.get("format") === "yaml" ? "yaml" : "json";
    const space = await db.space.findUnique({ where: { slug } });
    // Private projects answer 404 to outsiders, exactly like unknown ones.
    if (!space || !(await canViewSpaceId(space.id))) throw new AppError("NOT_FOUND", "Không tìm thấy space");
    const version = await db.apiVersion.findFirst({
      where: { spaceId: space.id, ...(label ? { label } : {}) },
      orderBy: [{ isDefault: "desc" }, { position: "asc" }],
    });
    if (!version) throw new AppError("NOT_FOUND", "Không tìm thấy phiên bản API");
    const doc = await exportVersion(version.id);
    return new Response(format === "yaml" ? toYaml(doc) : JSON.stringify(doc, null, 2), {
      headers: { "Content-Type": format === "yaml" ? "application/yaml; charset=utf-8" : "application/json; charset=utf-8", "Cache-Control": space.isPublic ? "public, max-age=60" : "private, no-store" },
    });
  } catch (e) {
    if (e instanceof AppError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
