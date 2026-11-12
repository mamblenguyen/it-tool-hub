"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Download, FileText, Loader2, RefreshCcw, ScanText, Trash2, Upload, Wand2 } from "lucide-react";
import { analyzePdfFile, convertMultiplePdfs, convertPdfToDocx, formatBytes, isPdfFile, renderPdfPage, type ConversionMode, type PdfAnalysis } from "@/modules/pdf-to-word/lib";

const MODES: { value: ConversionMode; label: string; helper: string }[] = [
  {
    value: "layout",
    label: "Giữ nguyên định dạng (khuyên dùng)",
    helper: "Giữ khổ giấy, lề, font, cỡ chữ, đậm/nghiêng, màu, canh lề, bảng và hình như PDF; chữ chỉnh sửa được. Trang scan tự động được OCR.",
  },
  {
    value: "layout-ocr",
    label: "OCR toàn bộ",
    helper: "Nhận dạng lại chữ từ hình ảnh của mọi trang. Dùng khi PDF có lớp chữ bị lỗi font (chữ ra ký tự lạ khi copy).",
  },
];

function normalizeDocxStem(value: string) {
  return value
    .replace(/[\\/]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9À-ỹ-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

function buildSuggestedDocxName(file: File) {
  const pdfName = file.name.replace(/\.pdf$/i, "");
  const filePath = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
  const parentFolder = filePath ? filePath.split(/[\\/]/).filter(Boolean).slice(0, -1).at(-1) ?? "" : "";

  const projectName = normalizeDocxStem(parentFolder) || "DoiHoaDao";
  const base = normalizeDocxStem(pdfName) || "document";

  if (/^hop[-_]?dong/i.test(base)) {
    return `hop-dong-${projectName}-365home.docx`;
  }

  return `${base}-${projectName}-365home.docx`;
}

const fileKey = (file: File) => `${file.name}|${file.size}|${file.lastModified}`;

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="text-[10px] uppercase tracking-[0.26em] text-muted-foreground">{label}</div>
      <div className="mt-3 truncate text-2xl font-bold text-foreground">{value}</div>
    </div>
  );
}

type Progress = { fileIndex: number; fileTotal: number; page: number; pageTotal: number; stage: string };

export function PdfToWordTool({ maxFileMb = 50, ocrEnabled = true }: { maxFileMb?: number; ocrEnabled?: boolean }) {
  const [files, setFiles] = useState<File[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [mode, setMode] = useState<ConversionMode>("layout");
  const [keepLineBreaks, setKeepLineBreaks] = useState(false);
  const [analysis, setAnalysis] = useState<{ key: string; data: PdfAnalysis } | null>(null);
  const [preview, setPreview] = useState<{ key: string; url: string; pageCount: number } | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [isBusy, setIsBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ url: string; name: string; message: string } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  const selectedFile = files.length > 0 ? files[Math.min(activeIndex, files.length - 1)] : null;
  const selectedKey = selectedFile ? fileKey(selectedFile) : "";
  const activeAnalysis = analysis && analysis.key === selectedKey ? analysis.data : null;
  const previewKey = `${selectedKey}|${previewPage}`;
  const activePreview = preview && preview.key === previewKey ? preview : null;
  const totalPages = activeAnalysis?.pageCount ?? activePreview?.pageCount ?? 0;

  // Phân tích PDF đang chọn (setState chỉ chạy sau await).
  useEffect(() => {
    if (!selectedFile) return;
    let cancelled = false;
    analyzePdfFile(selectedFile).then((data) => {
      if (!cancelled) setAnalysis({ key: fileKey(selectedFile), data });
    });
    return () => {
      cancelled = true;
    };
  }, [selectedFile]);

  // Ảnh xem trước trang đang chọn.
  useEffect(() => {
    if (!selectedFile) return;
    let cancelled = false;
    renderPdfPage(selectedFile, previewPage)
      .then(({ url, pageCount }) => {
        if (!cancelled) setPreview({ key: `${fileKey(selectedFile)}|${previewPage}`, url, pageCount });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [selectedFile, previewPage]);

  useEffect(
    () => () => {
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    },
    [],
  );

  const setResultBlob = (blob: Blob, name: string, message: string) => {
    if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    const url = URL.createObjectURL(blob);
    resultUrlRef.current = url;
    setResult({ url, name, message });
  };

  const addFiles = (incoming: FileList | File[]) => {
    const pdfs = Array.from(incoming).filter(isPdfFile);
    const picked = pdfs.filter((file) => file.size <= maxFileMb * 1024 * 1024);
    if (picked.length === 0) {
      setError(pdfs.length ? `Tệp PDF lớn hơn ${maxFileMb} MB. Hãy tách PDF thành nhiều phần nhỏ hơn.` : "Vui lòng chọn tệp PDF hợp lệ.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setError(pdfs.length > picked.length ? `Đã bỏ qua ${pdfs.length - picked.length} tệp lớn hơn ${maxFileMb} MB.` : null);
    setFiles((current) => [...current, ...picked.filter((file) => !current.some((existing) => fileKey(existing) === fileKey(file)))]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeFile = (file: File) => {
    setFiles((current) => current.filter((item) => item !== file));
    setActiveIndex(0);
    setPreviewPage(1);
  };

  const handleConvert = async () => {
    if (files.length === 0) {
      setError("Vui lòng chọn ít nhất một tệp PDF.");
      return;
    }

    setIsBusy(true);
    setError(null);
    setResult(null);
    let fileIndex = 0;
    const onProgress = ({ page, total, stage }: { page: number; total: number; stage: string }) =>
      setProgress({ fileIndex, fileTotal: files.length, page, pageTotal: total, stage });

    try {
      const started = performance.now();
      if (files.length === 1) {
        const blob = await convertPdfToDocx(files[0], { mode, keepLineBreaks, ocrEnabled, onProgress });
        setResultBlob(blob, buildSuggestedDocxName(files[0]), `Đã tạo DOCX (${formatBytes(blob.size)}) trong ${((performance.now() - started) / 1000).toFixed(1)} giây.`);
      } else {
        const blob = await convertMultiplePdfs(files, {
          mode,
          keepLineBreaks,
          ocrEnabled,
          onProgress,
          nameOf: buildSuggestedDocxName,
          onFile: (index) => {
            fileIndex = index;
          },
        });
        setResultBlob(blob, "365-pdf-to-word.zip", `Đã tạo ZIP gồm ${files.length} file DOCX (${formatBytes(blob.size)}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tạo file Word từ PDF.");
    } finally {
      setIsBusy(false);
      setProgress(null);
    }
  };

  const handleReset = () => {
    setFiles([]);
    setActiveIndex(0);
    setPreviewPage(1);
    setResult(null);
    setError(null);
    setMode("layout");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDownload = () => {
    if (!result) return;
    const anchor = document.createElement("a");
    anchor.href = result.url;
    anchor.download = result.name;
    anchor.click();
  };

  const progressPercent = progress ? ((progress.fileIndex + (progress.page - 1) / Math.max(1, progress.pageTotal)) / progress.fileTotal) * 100 : 0;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">
      <section className="rounded-3xl border bg-gradient-to-br from-amber-500/10 via-orange-500/5 to-rose-500/10 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-700 dark:text-amber-300">Chuyển PDF sang Word</p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground">Chuyển PDF sang DOCX giữ nguyên định dạng</h1>
          </div>
          <button type="button" onClick={handleReset} className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium text-foreground hover:bg-accent">
            <RefreshCcw className="h-4 w-4" />
            Làm lại
          </button>
        </div>
        <p className="mt-3 max-w-3xl text-sm text-muted-foreground">
          Khổ giấy, lề, font chữ, cỡ chữ, đậm/nghiêng/gạch chân, màu chữ, canh lề, khoảng cách dòng, bảng biểu và hình ảnh được dựng lại như PDF gốc — chữ vẫn chỉnh sửa được trong Word. File được xử lý ngay trên trình duyệt, không tải lên máy chủ.
        </p>
      </section>

      <section className="mt-8 grid gap-5 md:grid-cols-4">
        <StatCard label="Tệp" value={String(files.length)} />
        <StatCard label="Trang" value={String(totalPages)} />
        <StatCard label="Loại PDF" value={activeAnalysis ? activeAnalysis.classification : "—"} />
        <StatCard label="Dung lượng" value={selectedFile ? formatBytes(selectedFile.size) : "0 KB"} />
      </section>

      <section className="mt-8 grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <div className="rounded-3xl border bg-card p-5 shadow-sm">
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragOver(false);
                if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
              }}
              className={`rounded-2xl border border-dashed p-6 text-center transition dark:bg-amber-950/20 ${isDragOver ? "border-amber-500 bg-amber-100/60" : "border-amber-300 bg-amber-50/40 dark:border-amber-700"}`}
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300">
                <Upload className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-foreground">Kéo thả PDF vào đây</h2>
              <p className="mt-2 text-sm text-muted-foreground">hoặc chọn nhiều file PDF cùng lúc để chuyển đổi hàng loạt.</p>
              <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-amber-500">
                <FileText className="h-4 w-4" />
                Chọn file
                <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={(event) => event.target.files && addFiles(event.target.files)} />
              </label>
            </div>

            {files.length > 0 && (
              <div className="mt-5 space-y-2">
                {files.map((file, index) => (
                  <div key={fileKey(file)} className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 ${file === selectedFile ? "border-amber-400 bg-amber-50/60 dark:bg-amber-950/30" : "bg-background"}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveIndex(index);
                        setPreviewPage(1);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-sm font-medium text-foreground">{file.name}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">{formatBytes(file.size)}</div>
                    </button>
                    <button type="button" onClick={() => removeFile(file)} aria-label={`Xoá ${file.name}`} className="rounded-lg border p-2 text-muted-foreground hover:bg-accent">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-3xl border bg-card p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Wand2 className="h-4 w-4 text-amber-600" />
              Chuyển đổi
            </div>

            <div className="mt-4 grid gap-3">
              {MODES.filter((item) => ocrEnabled || item.value !== "layout-ocr").map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setMode(item.value)}
                  className={`rounded-2xl border p-4 text-left transition ${mode === item.value ? "border-amber-500 bg-amber-500/10" : "border-border bg-background hover:bg-accent"}`}
                >
                  <div className="flex items-center gap-2 text-base font-semibold text-foreground">
                    {item.value === "layout-ocr" ? <ScanText className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                    {item.label}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{ocrEnabled ? item.helper : item.helper.replace(" Trang scan tự động được OCR.", " OCR đang tắt: trang scan được giữ dạng ảnh.")}</div>
                </button>
              ))}
            </div>

            <label className="mt-4 flex items-start gap-3 rounded-2xl border bg-background p-3 text-sm">
              <input type="checkbox" checked={keepLineBreaks} onChange={(event) => setKeepLineBreaks(event.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-600" />
              <span>
                <span className="font-medium text-foreground">Giữ đúng chỗ xuống dòng như PDF</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">Bật khi máy không có đúng font của PDF (dòng chữ bị dàn khác). Tắt để khi sửa chữ, Word tự dàn lại dòng trong đoạn.</span>
              </span>
            </label>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="button" onClick={handleConvert} disabled={isBusy || files.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-60">
                {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                {isBusy ? "Đang chuyển đổi..." : files.length > 1 ? `Chuyển ${files.length} file (ZIP)` : "Tạo DOCX"}
              </button>
              {result && (
                <button type="button" onClick={handleDownload} className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground hover:bg-accent">
                  <Download className="h-4 w-4" />
                  Tải xuống {result.name.endsWith(".zip") ? "ZIP" : "DOCX"}
                </button>
              )}
            </div>

            {progress && (
              <div className="mt-4 space-y-1.5">
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-amber-500 transition-all" style={{ width: `${Math.min(100, progressPercent)}%` }} />
                </div>
                <p className="text-xs text-muted-foreground">
                  {progress.fileTotal > 1 && `File ${progress.fileIndex + 1}/${progress.fileTotal} · `}Trang {progress.page}/{progress.pageTotal} · {progress.stage}
                </p>
              </div>
            )}

            {result && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">{result.message}</div>}
            {error && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{error}</div>}
          </div>

          {activeAnalysis && (
            <div className="rounded-3xl border bg-card p-5 shadow-sm">
              <h2 className="text-lg font-semibold text-foreground">Phân tích PDF</h2>
              <div className="mt-4 grid gap-3 text-sm text-muted-foreground">
                <div className="flex items-center justify-between gap-3 rounded-xl border bg-background px-3 py-2">
                  <span>Lớp chữ (copy được chữ)</span>
                  <span className="font-medium text-foreground">{activeAnalysis.hasTextLayer ? "Có" : "Không — cần OCR"}</span>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl border bg-background px-3 py-2">
                  <span>Trang scan</span>
                  <span className="font-medium text-foreground">{activeAnalysis.scannedPages}</span>
                </div>
                {activeAnalysis.warnings.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    {activeAnalysis.warnings.map((warning) => (
                      <div key={warning}>{warning}</div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-3xl border bg-card p-5 shadow-sm xl:sticky xl:top-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-foreground">Xem trước PDF</h2>
              {activeAnalysis && <span className="rounded-full border bg-muted/50 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{activeAnalysis.classification}</span>}
            </div>

            <div className="relative mt-4 min-h-[260px] overflow-hidden rounded-2xl border bg-muted/30">
              {activePreview ? (
                <Image src={activePreview.url} alt={`Trang ${previewPage}`} width={900} height={1270} unoptimized className="h-auto max-h-[720px] w-full object-contain" />
              ) : (
                <div className="flex min-h-[260px] items-center justify-center text-sm text-muted-foreground">{selectedFile ? "Đang tạo ảnh xem trước…" : "Chưa có PDF được chọn."}</div>
              )}
            </div>

            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between gap-3">
                <button type="button" disabled={previewPage <= 1} onClick={() => setPreviewPage((current) => Math.max(1, current - 1))} className="rounded-xl border px-3 py-2 text-sm text-foreground hover:bg-accent disabled:opacity-50">
                  Trước
                </button>
                <span className="text-sm text-muted-foreground">
                  Trang {Math.min(previewPage, totalPages)} / {totalPages}
                </span>
                <button type="button" disabled={previewPage >= totalPages} onClick={() => setPreviewPage((current) => Math.min(totalPages, current + 1))} className="rounded-xl border px-3 py-2 text-sm text-foreground hover:bg-accent disabled:opacity-50">
                  Tiếp
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
