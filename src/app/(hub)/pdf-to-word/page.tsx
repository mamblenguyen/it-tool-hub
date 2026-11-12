import { requireToolPage } from "@/core/auth/session";
import { PdfToWordTool } from "@/modules/pdf-to-word/PdfToWordTool";

export default async function PdfToWordPage() {
  await requireToolPage("pdf-to-word", "/pdf-to-word");
  return <PdfToWordTool />;
}
