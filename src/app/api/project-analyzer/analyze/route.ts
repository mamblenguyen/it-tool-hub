import { NextResponse } from "next/server";
import { assertSameOrigin, requireUser, toolRole } from "@/core/auth/session";
import { AppError } from "@/core/errors";
import { logger } from "@/core/logger";
import { configBool, configNumber, getToolConfig } from "@/core/tool-settings";
import { rateLimit } from "@/core/rate-limit";
import { analyzeProjectBundle, type ProjectFile } from "@/modules/project-analyzer/service";
import { fetchGitHubRepository, loadZipUpload, normalizeGitHubRepoUrl } from "@/modules/project-analyzer/source";

export { normalizeGitHubRepoUrl };

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    if (!toolRole(user, "project-analyzer")) throw new AppError("FORBIDDEN", "Bạn chưa được cấp quyền dùng Phân tích dự án");
    await rateLimit(`project-analyzer:${user.id}`, 10, 60_000);

    const formData = await req.formData();
    const repoUrl = formData.get("repoUrl")?.toString().trim();
    const zipFile = formData.get("zip");

    const config = await getToolConfig("project-analyzer");
    let files: ProjectFile[];
    if (zipFile instanceof File && zipFile.size > 0) {
      files = await loadZipUpload(zipFile, configNumber(config, "PROJECT_ANALYZER_MAX_UPLOAD_MB") * 1024 * 1024);
    } else if (repoUrl) {
      if (!configBool(config, "PROJECT_ANALYZER_ALLOW_GIT_URL")) throw new AppError("FORBIDDEN", "Quản trị viên đã tắt phân tích từ GitHub URL. Hãy upload ZIP.");
      files = await fetchGitHubRepository(repoUrl);
    } else {
      throw new AppError("VALIDATION", "Vui lòng nhập URL repository hoặc upload file ZIP.");
    }

    const report = analyzeProjectBundle({ files });
    return NextResponse.json({ ok: true, report }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AppError) return NextResponse.json({ ok: false, message: error.message }, { status: error.status });
    logger.error("project-analyzer failed", { error });
    return NextResponse.json({ ok: false, message: "Phân tích dự án thất bại." }, { status: 500 });
  }
}
