import { requireToolPage } from "@/core/auth/session";
import { configBool, configNumber, getToolConfig } from "@/core/tool-settings";
import { PdfToWordTool } from "@/modules/pdf-to-word/PdfToWordTool";

export default async function PdfToWordPage() {
  await requireToolPage("pdf-to-word", "/pdf-to-word");
  const config = await getToolConfig("pdf-to-word");
  return <PdfToWordTool maxFileMb={configNumber(config, "PDF_TO_WORD_MAX_FILE_MB")} ocrEnabled={configBool(config, "PDF_TO_WORD_ENABLE_OCR")} />;
}
