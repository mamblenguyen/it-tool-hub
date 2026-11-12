/**
 * Nạp pdf.js khi cần (chỉ trên trình duyệt). Import tĩnh ở đầu file client component sẽ chạy cả
 * khi server render và lỗi vì Node không có DOMMatrix/canvas.
 */
type PdfjsModule = typeof import("pdfjs-dist");

let loader: Promise<PdfjsModule> | null = null;

export function loadPdfjs(): Promise<PdfjsModule> {
  loader ??= import("pdfjs-dist").then((lib) => {
    lib.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    return lib;
  });
  return loader;
}

export async function openPdf(file: Blob) {
  const lib = await loadPdfjs();
  return lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    // Cần để biết tên font gốc (Times New Roman, Arial…) của từng đoạn chữ.
    fontExtraProperties: true,
  }).promise;
}

/** Giải phóng tài liệu và worker của pdf.js. */
export async function closePdf(pdf: PdfDocument) {
  await pdf.loadingTask.destroy();
}

export type PdfDocument = Awaited<ReturnType<typeof openPdf>>;
export type PdfPage = Awaited<ReturnType<PdfDocument["getPage"]>>;
