import { configBool, configNumber, getToolConfig } from "@/core/tool-settings";
import { ProjectAnalyzerForm } from "@/modules/project-analyzer/ProjectAnalyzerForm";

export default async function ProjectAnalyzerPage() {
  const config = await getToolConfig("project-analyzer");
  return <ProjectAnalyzerForm maxUploadMb={configNumber(config, "PROJECT_ANALYZER_MAX_UPLOAD_MB")} allowGitUrl={configBool(config, "PROJECT_ANALYZER_ALLOW_GIT_URL")} />;
}
