import "server-only";
import { configNumber, getToolConfig } from "@/core/tool-settings";
import { setImportLimits } from "./import-limits";

/** Loads the import limits saved at /admin/tool-settings (call before parsing an upload or rendering the import form). */
export async function loadImportLimits() {
  const config = await getToolConfig("docs");
  setImportLimits({ mb: configNumber(config, "OPENAPI_MAX_MB"), endpoints: configNumber(config, "OPENAPI_MAX_ENDPOINTS") });
}
