import { configNumber, getToolConfig } from "@/core/tool-settings";
import { DocCompareTool } from "@/modules/doc-compare/DocCompareTool";

export default async function DocComparePage() {
  const config = await getToolConfig("doc-compare");
  return <DocCompareTool maxFileMb={configNumber(config, "DOC_COMPARE_MAX_FILE_MB")} maxPages={configNumber(config, "DOC_COMPARE_MAX_PAGES")} />;
}
