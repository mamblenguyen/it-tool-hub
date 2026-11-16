"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Globe2, ImageIcon, Layers, PackageCheck, Sparkles, Wand2 } from "lucide-react";
import { PanoramaViewer } from "@/modules/image-studio/components/panorama-viewer";
import { ASPECT_PRESETS, createZipFromImages, DEFAULT_FISHEYE_FOV, DEFAULT_FISHEYE_SHARPEN, formatBytes, IMAGE_PRESETS, isInspFile, loadProcessingSource, normalizeCropRect, processImages, resolveAspectPreset, resolvePanoramaCrop, resolvePresetSize, resolveReferenceStylePreset, type ImageStudioOptions, type ProcessedImage } from "@/modules/image-studio/lib";

const defaultOptions: ImageStudioOptions = {
  outputFormat: "image/jpeg",
  quality: 0.92,
  compressionMode: "quality",
  resizeMode: "none",
  width: 1600,
  height: 900,
  keepRatio: true,
  rotate: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  grayscale: false,
  stripMetadata: true,
  maxDimension: 0,
  presetSize: "",
  referenceStyle: "standard",
  cropX: 0,
  cropY: 0,
  cropWidth: 0,
  cropHeight: 0,
  watermarkText: "",
  watermarkOpacity: 0.25,
  watermarkSize: 32,
  backgroundColor: "transparent",
  fisheyeFov: DEFAULT_FISHEYE_FOV,
  fisheyeSharpen: DEFAULT_FISHEYE_SHARPEN,
};

const clampNumber = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">{label}</div>
      <div className="mt-3 text-2xl font-bold text-foreground">{value}</div>
    </div>
  );
}

const PREVIEW_MAX_WIDTH = 1600;
const ACCEPTED_FILE = /\.(jpe?g|png|webp|avif|gif|bmp|tif|tiff|heic|heif|insp)$/i;
const THUMBNAIL_OPTIONS = [
  { value: 0, label: "Không tạo" },
  { value: 480, label: "480px" },
  { value: 800, label: "800px" },
  { value: 1200, label: "1200px" },
] as const;

type Preview = { key: string; url: string; sourceWidth: number; sourceHeight: number };

function acceptImages(list: FileList | null | undefined) {
  return Array.from(list ?? []).filter((file) => file.type.startsWith("image/") || ACCEPTED_FILE.test(file.name));
}

function revokeResultUrls(images: ProcessedImage[]) {
  for (const image of images) {
    URL.revokeObjectURL(image.url);
    URL.revokeObjectURL(image.sourcePreviewUrl);
  }
}

export function ImageStudioApp({ maxFileMb, defaultFormat }: { maxFileMb: number; defaultFormat: "jpeg" | "png" | "webp" }) {
  const [files, setFiles] = useState<File[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [options, setOptions] = useState<ImageStudioOptions>(() => ({ ...defaultOptions, outputFormat: `image/${defaultFormat}` }));
  const [results, setResults] = useState<ProcessedImage[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [namePrefix, setNamePrefix] = useState("");
  const [thumbnailWidth, setThumbnailWidth] = useState(0);
  const [isDragOver, setIsDragOver] = useState(false);
  const cropAreaRef = useRef<HTMLDivElement | null>(null);
  const [draggingCrop, setDraggingCrop] = useState<{ startX: number; startY: number; currentX: number; currentY: number } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const resultsRef = useRef<ProcessedImage[]>([]);

  const activeFile = files.length > 0 ? files[Math.min(activeIndex, files.length - 1)] : undefined;
  const previewKey = activeFile ? `${activeFile.name}|${activeFile.size}|${activeFile.lastModified}|${options.fisheyeFov}|${options.fisheyeSharpen}` : "";
  const activePreview = preview && preview.key === previewKey ? preview : null;
  const isPanoramaPreview = !!activePreview && Math.abs(activePreview.sourceWidth / activePreview.sourceHeight - 2) < 0.05;

  const totalOriginal = useMemo(() => results.reduce((sum, item) => sum + item.originalSize, 0), [results]);
  const totalOutput = useMemo(() => results.reduce((sum, item) => sum + item.outputSize, 0), [results]);
  const averageSavings = useMemo(() => {
    if (totalOriginal === 0) return 0;
    return Math.max(0, ((totalOriginal - totalOutput) / totalOriginal) * 100);
  }, [totalOriginal, totalOutput]);

  const updateOption = <K extends keyof ImageStudioOptions>(key: K, value: ImageStudioOptions[K]) => {
    setOptions((current) => ({ ...current, [key]: value }));
  };

  const replaceResults = (next: ProcessedImage[]) => {
    revokeResultUrls(resultsRef.current.filter((item) => !next.includes(item)));
    resultsRef.current = next;
    setResults(next);
  };

  const selectFiles = (list: FileList | null | undefined) => {
    const images = acceptImages(list);
    const accepted = images.filter((file) => file.size <= maxFileMb * 1024 * 1024);
    const tooBig = images.length - accepted.length;
    if (accepted.length === 0) {
      if (tooBig) setError(`Ảnh lớn hơn ${maxFileMb} MB nên không được thêm.`);
      return;
    }
    setFiles(accepted);
    setActiveIndex(0);
    setError(tooBig ? `Đã bỏ qua ${tooBig} ảnh lớn hơn ${maxFileMb} MB.` : null);
  };

  const handleSubmit = async () => {
    if (files.length === 0) {
      setError("Vui lòng chọn ít nhất một file hình ảnh.");
      return;
    }

    setIsProcessing(true);
    setError(null);
    setDoneMessage(null);

    try {
      const processed = await processImages(files, options, {
        namePrefix,
        thumbnailWidth,
        onProgress: (done, total, name) => setProgress({ done, total, name }),
      });
      replaceResults(processed);
      setDoneMessage(`Đã xử lý ${processed.length} ảnh thành công.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xử lý ảnh.");
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  };

  const addExportedView = (image: ProcessedImage) => {
    replaceResults([image, ...resultsRef.current]);
    setDoneMessage(`Đã chụp ${image.outputName} (${image.width}×${image.height}) — xem ở mục Kết quả bên dưới.`);
  };

  const downloadFile = (image: ProcessedImage) => {
    const anchor = document.createElement("a");
    anchor.href = image.url;
    anchor.download = image.outputName;
    anchor.click();
  };

  const downloadZip = async () => {
    if (results.length === 0) return;
    const zipBlob = await createZipFromImages(results);
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(zipBlob);
    const safePrefix = namePrefix.trim().replace(/[^\p{L}\p{N}_-]+/gu, "-");
    anchor.download = safePrefix ? `${safePrefix}.zip` : "365-image-studio.zip";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
  };

  const applyAspectPreset = (preset: string) => {
    const resolved = resolveAspectPreset(preset);
    if (!resolved) return;
    updateOption("presetSize", "");
    updateOption("keepRatio", true);
    updateOption("resizeMode", "fit");
    updateOption("width", resolved.width);
    updateOption("height", resolved.height);
  };

  const applyReferenceStylePreset = (preset: string) => {
    const resolved = resolveReferenceStylePreset(preset);
    if (!resolved) return;
    updateOption("referenceStyle", preset as ImageStudioOptions["referenceStyle"]);
    updateOption("keepRatio", true);
    // Panorama 360° xuất ở độ phân giải gốc, không thu nhỏ.
    updateOption("resizeMode", preset === "panorama-360" ? "none" : "fit");
    updateOption("width", resolved.width);
    updateOption("height", resolved.height);
  };

  const resetCrop = () => {
    updateOption("cropX", 0);
    updateOption("cropY", 0);
    updateOption("cropWidth", 0);
    updateOption("cropHeight", 0);
    setDraggingCrop(null);
  };

  const pointerInCropArea = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: clampNumber(event.clientX - rect.left, 0, rect.width), y: clampNumber(event.clientY - rect.top, 0, rect.height) };
  };

  const handleCropPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!activePreview) return;
    const point = pointerInCropArea(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingCrop({ startX: point.x, startY: point.y, currentX: point.x, currentY: point.y });
  };

  const handleCropPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingCrop) return;
    const point = pointerInCropArea(event);
    setDraggingCrop((current) => (current ? { ...current, currentX: point.x, currentY: point.y } : current));
  };

  const handleCropPointerUp = () => {
    if (!draggingCrop || !cropAreaRef.current || !activePreview) {
      setDraggingCrop(null);
      return;
    }

    // Khung preview có cùng tỷ lệ với ảnh nguồn nên chỉ cần nhân theo tỷ lệ là ra toạ độ thật.
    const rect = cropAreaRef.current.getBoundingClientRect();
    const scaleX = activePreview.sourceWidth / rect.width;
    const scaleY = activePreview.sourceHeight / rect.height;
    const x = Math.min(draggingCrop.startX, draggingCrop.currentX);
    const y = Math.min(draggingCrop.startY, draggingCrop.currentY);
    const width = Math.abs(draggingCrop.currentX - draggingCrop.startX);
    const height = Math.abs(draggingCrop.currentY - draggingCrop.startY);
    setDraggingCrop(null);
    if (width < 8 || height < 8) return; // bấm nhầm, không phải kéo

    updateOption("cropX", Math.round(x * scaleX));
    updateOption("cropY", Math.round(y * scaleY));
    updateOption("cropWidth", Math.round(width * scaleX));
    updateOption("cropHeight", Math.round(height * scaleY));
  };

  const draggingRect = draggingCrop
    ? {
        left: Math.min(draggingCrop.startX, draggingCrop.currentX),
        top: Math.min(draggingCrop.startY, draggingCrop.currentY),
        width: Math.abs(draggingCrop.currentX - draggingCrop.startX),
        height: Math.abs(draggingCrop.currentY - draggingCrop.startY),
      }
    : null;

  // Vùng sẽ được cắt khi xử lý, tính theo % để vẽ khung lên preview.
  const appliedCrop = useMemo(() => {
    if (!activePreview || !activeFile) return null;
    const { sourceWidth, sourceHeight } = activePreview;
    const isPanoramaInput = isInspFile(activeFile) || sourceWidth > sourceHeight * 1.5;
    const reference = isPanoramaInput && options.referenceStyle !== "standard" ? resolvePanoramaCrop(sourceWidth, sourceHeight, options.referenceStyle) : null;
    const crop = normalizeCropRect(
      reference ?? {
        x: options.cropX,
        y: options.cropY,
        width: options.cropWidth > 0 ? options.cropWidth : sourceWidth,
        height: options.cropHeight > 0 ? options.cropHeight : sourceHeight,
      },
      sourceWidth,
      sourceHeight,
    );
    if (crop.x === 0 && crop.y === 0 && crop.width === sourceWidth && crop.height === sourceHeight) return null;
    return {
      left: `${(crop.x / sourceWidth) * 100}%`,
      top: `${(crop.y / sourceHeight) * 100}%`,
      width: `${(crop.width / sourceWidth) * 100}%`,
      height: `${(crop.height / sourceHeight) * 100}%`,
      label: `${crop.width}×${crop.height}`,
    };
  }, [activePreview, activeFile, options.referenceStyle, options.cropX, options.cropY, options.cropWidth, options.cropHeight]);

  const hasInspFile = files.some((file) => isInspFile(file));

  // Dựng ảnh preview (INSP đã ghép, thu nhỏ cho nhẹ). setState chỉ chạy sau await nên không gây render dây chuyền.
  useEffect(() => {
    if (!activeFile) return;
    let cancelled = false;

    (async () => {
      const { source, width, height } = await loadProcessingSource(activeFile, { fisheyeFov: options.fisheyeFov, fisheyeSharpen: options.fisheyeSharpen });
      if (cancelled) return;
      const scale = Math.min(1, PREVIEW_MAX_WIDTH / width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
      if (cancelled || !blob) return;
      const url = URL.createObjectURL(blob);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = url;
      setPreview({ key: previewKey, url, sourceWidth: width, sourceHeight: height });
    })().catch((err: unknown) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Không thể đọc ảnh để xem trước.");
    });

    return () => {
      cancelled = true;
    };
  }, [activeFile, previewKey, options.fisheyeFov, options.fisheyeSharpen]);

  // Dọn URL tạm khi rời trang.
  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      revokeResultUrls(resultsRef.current);
    },
    [],
  );

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">
      <section className="rounded-3xl border bg-gradient-to-br from-pink-500/10 via-violet-500/5 to-cyan-500/10 p-6">
        <div className="flex items-center gap-3 text-pink-700 dark:text-pink-300">
          <div className="rounded-xl bg-pink-500/10 p-2.5">
            <ImageIcon className="h-6 w-6" />
          </div>
          <span className="text-sm font-medium uppercase tracking-[0.22em]">Xử lý ảnh</span>
        </div>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">Xử lý ảnh nhanh, gọn và không cần cài app</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Chuyển đổi định dạng, resize, nén và chỉnh sửa ảnh trực tiếp trên trình duyệt. Mỗi file được xử lý ở client để bảo toàn hiệu năng và tiết kiệm bandwith.
        </p>
      </section>

      <section className="mt-8 grid gap-4 md:grid-cols-4">
        <StatCard label="File tải lên" value={String(files.length)} />
        <StatCard label="Ảnh xử lý" value={String(results.length)} />
        <StatCard label="Dung lượng trước" value={formatBytes(totalOriginal)} />
        <StatCard label="Tiết kiệm" value={`${averageSavings.toFixed(0)}%`} />
      </section>

      <section className="mt-8 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-3xl border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-pink-600" />
            <h2 className="text-lg font-semibold">Tải lên ảnh</h2>
          </div>

          <label
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragOver(false);
              selectFiles(event.dataTransfer.files);
            }}
            className={`mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground transition hover:border-pink-500 hover:bg-pink-50 dark:bg-pink-950/20 ${isDragOver ? "border-pink-500 bg-pink-100" : "border-pink-300 bg-pink-50/60"}`}
          >
            <input
              multiple
              type="file"
              accept="image/*,.bmp,.tif,.tiff,.heic,.heif,.insp"
              className="hidden"
              onChange={(event) => {
                selectFiles(event.target.files);
                event.target.value = "";
              }}
            />
            <span className="rounded-full bg-pink-600 px-3 py-1 text-xs font-medium uppercase tracking-[0.16em] text-white">Upload</span>
            <span className="mt-3">Kéo thả hoặc chọn nhiều ảnh cùng lúc</span>
            <span className="mt-1 text-xs">JPG, PNG, WEBP, AVIF, TIFF, HEIC, INSP</span>
          </label>

          {files.length > 0 && (
            <div className="mt-5 max-h-64 space-y-2 overflow-y-auto pr-1">
              {files.map((file, index) => (
                <button
                  type="button"
                  key={`${file.name}-${file.size}-${file.lastModified}`}
                  onClick={() => setActiveIndex(index)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-sm transition ${file === activeFile ? "border-pink-400 bg-pink-50 dark:bg-pink-950/30" : "bg-muted/30 hover:bg-muted"}`}
                >
                  <span className="truncate pr-2">
                    {file.name}
                    {isInspFile(file) && <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">360°</span>}
                  </span>
                  <span className="shrink-0 text-muted-foreground">{formatBytes(file.size)}</span>
                </button>
              ))}
              <p className="text-xs text-muted-foreground">Bấm vào một ảnh để xem trước / xem 360°.</p>
            </div>
          )}

          {files.length > 0 && (
            <div className="mt-5 space-y-3 rounded-2xl border bg-muted/30 p-3 text-sm">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-pink-600" />
                <span className="font-medium text-foreground">Xử lý hàng loạt</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">
                  <span className="text-xs font-medium text-foreground">Mã phòng / tiền tố tên file</span>
                  <input
                    value={namePrefix}
                    onChange={(event) => setNamePrefix(event.target.value)}
                    placeholder="vd. P302 → P302-01.jpg, P302-02.jpg"
                    className="rounded-xl border bg-background px-3 py-2 outline-none focus:border-pink-500"
                  />
                </label>
                <label className="grid gap-1">
                  <span className="text-xs font-medium text-foreground">Kèm thumbnail (thư mục thumbs/ trong ZIP)</span>
                  <select value={thumbnailWidth} onChange={(event) => setThumbnailWidth(Number(event.target.value))} className="rounded-xl border bg-background px-3 py-2 outline-none focus:border-pink-500">
                    {THUMBNAIL_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="text-xs text-muted-foreground">Ảnh được xử lý lần lượt theo thứ tự trong danh sách. Để trống tiền tố thì giữ tên gốc.</p>
            </div>
          )}

          {activeFile && isPanoramaPreview && (
            <div className="mt-5 space-y-3 rounded-2xl border bg-muted/30 p-3 text-sm">
              <div className="flex items-center gap-2">
                <Globe2 className="h-4 w-4 text-violet-600" />
                <span className="font-medium text-foreground">Xem 360° &amp; chụp góc</span>
                <span className="truncate text-xs text-muted-foreground">— {activeFile.name}</span>
              </div>
              <PanoramaViewer
                file={activeFile}
                fisheyeFov={options.fisheyeFov}
                fisheyeSharpen={options.fisheyeSharpen}
                outputFormat={options.outputFormat}
                quality={options.quality}
                onExport={addExportedView}
              />
            </div>
          )}
        </div>

        <div className="rounded-3xl border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-violet-600" />
            <h2 className="text-lg font-semibold">Cài đặt xử lý</h2>
          </div>

          <div className="mt-5 space-y-5 text-sm">
            <div className="grid gap-2">
              <label className="font-medium text-foreground">Định dạng đầu ra</label>
              <select
                value={options.outputFormat}
                onChange={(event) => updateOption("outputFormat", event.target.value as ImageStudioOptions["outputFormat"])}
                className="rounded-xl border bg-background px-3 py-2.5 outline-none focus:border-pink-500"
              >
                <option value="image/jpeg">JPG / JPEG</option>
                <option value="image/png">PNG</option>
                <option value="image/webp">WebP</option>
              </select>
            </div>

            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <label className="font-medium text-foreground">Chất lượng tối đa</label>
                <span className="text-xs text-muted-foreground">{options.quality.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1}
                step={0.01}
                value={options.quality}
                onChange={(event) => updateOption("quality", Number(event.target.value))}
                className="w-full accent-pink-500"
              />
              <p className="text-xs text-muted-foreground">Tool tự tìm mức nén thấp nhất mà ảnh vẫn giống gốc, không vượt quá mức này.</p>
            </div>

            <div className="grid gap-2">
              <label className="font-medium text-foreground">Chế độ nén</label>
              <select
                value={options.compressionMode}
                onChange={(event) => updateOption("compressionMode", event.target.value as ImageStudioOptions["compressionMode"])}
                className="rounded-xl border bg-background px-3 py-2.5 outline-none focus:border-pink-500"
              >
                <option value="lossless">Không mất chất lượng (Lossless)</option>
                <option value="quality">Chất lượng cao — mắt thường không thấy khác (khuyên dùng)</option>
                <option value="maximum">Nén tối đa — khác biệt rất nhỏ</option>
              </select>
              <p className="text-xs text-muted-foreground">
                {options.compressionMode === "lossless"
                  ? "Ảnh JPEG không chỉnh sửa: chỉ bỏ metadata, giữ nguyên 100% điểm ảnh. PNG/WebP: nén lossless."
                  : "File ra không bao giờ lớn hơn file gốc khi ảnh không bị chỉnh sửa."}
              </p>
            </div>

            <div className="grid gap-2">
              <label className="font-medium text-foreground">Màu nền (vùng trong suốt)</label>
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { value: "transparent", label: "Trong suốt" },
                  { value: "#ffffff", label: "Trắng" },
                  { value: "#000000", label: "Đen" },
                ].map((item) => {
                  const active = (options.backgroundColor ?? "transparent") === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => updateOption("backgroundColor", item.value)}
                      className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${active ? "border-pink-500 bg-pink-500/10 text-foreground" : "bg-background text-muted-foreground"}`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border"
                        style={item.value === "transparent" ? { backgroundImage: "repeating-conic-gradient(#ccc 0 25%, #fff 0 50%)", backgroundSize: "6px 6px" } : { background: item.value }}
                      />
                      {item.label}
                    </button>
                  );
                })}
                <label className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${!["transparent", "#ffffff", "#000000"].includes(options.backgroundColor ?? "transparent") ? "border-pink-500 bg-pink-500/10 text-foreground" : "bg-background text-muted-foreground"}`}>
                  <input
                    type="color"
                    value={options.backgroundColor && options.backgroundColor.startsWith("#") ? options.backgroundColor : "#ffffff"}
                    onChange={(event) => updateOption("backgroundColor", event.target.value)}
                    className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  Màu khác
                </label>
              </div>
              <p className="text-xs text-muted-foreground">
                {options.outputFormat === "image/jpeg" && (options.backgroundColor ?? "transparent") === "transparent"
                  ? "JPG không hỗ trợ trong suốt — vùng trong suốt sẽ được tô trắng. Muốn giữ trong suốt hãy chọn PNG hoặc WebP."
                  : "Chỉ ảnh hưởng tới ảnh có nền trong suốt (vd. PNG đã tách nền)."}
              </p>
            </div>

            <div className="grid gap-2">
              <label className="font-medium text-foreground">Preset kích thước</label>
              <select
                value={options.presetSize}
                onChange={(event) => {
                  updateOption("presetSize", event.target.value);
                  const preset = resolvePresetSize(event.target.value);
                  if (preset) {
                    updateOption("width", preset.width);
                    updateOption("height", preset.height);
                  }
                }}
                className="rounded-xl border bg-background px-3 py-2.5 outline-none focus:border-pink-500"
              >
                <option value="">Tùy chỉnh</option>
                {IMAGE_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>{preset}</option>
                ))}
              </select>
            </div>

            <div className="grid gap-2">
              <label className="font-medium text-foreground">Mẫu bố cục tham chiếu</label>
              <select
                value={options.referenceStyle}
                onChange={(event) => {
                  const nextValue = event.target.value as ImageStudioOptions["referenceStyle"];
                  updateOption("referenceStyle", nextValue);
                  applyReferenceStylePreset(nextValue);
                }}
                className="rounded-xl border bg-background px-3 py-2.5 outline-none focus:border-pink-500"
              >
                <option value="standard">Chuẩn</option>
                <option value="panorama-360">Panorama 360°</option>
                <option value="room-wide">Không gian rộng</option>
                <option value="portrait-v">Portrait</option>
              </select>
              <p className="text-xs text-muted-foreground">Chọn mẫu này để tạo ảnh gần giống kiểu ảnh 2: panorama rộng, mở không gian, hoặc khung dọc.</p>
            </div>

            <div className="grid gap-2">
              <label className="font-medium text-foreground">Resize mode</label>
              <select
                value={options.resizeMode}
                onChange={(event) => updateOption("resizeMode", event.target.value as ImageStudioOptions["resizeMode"])}
                className="rounded-xl border bg-background px-3 py-2.5 outline-none focus:border-pink-500"
              >
                <option value="none">Không đổi kích thước</option>
                <option value="width">Theo chiều rộng</option>
                <option value="height">Theo chiều cao</option>
                <option value="fit">Fit</option>
                <option value="fill">Fill</option>
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-medium text-foreground">Chiều rộng</label>
                <input
                  type="number"
                  min={1}
                  value={options.width}
                  onChange={(event) => updateOption("width", Number(event.target.value) || 0)}
                  className="mt-2 w-full rounded-xl border bg-background px-3 py-2.5 outline-none"
                />
              </div>
              <div>
                <label className="font-medium text-foreground">Chiều cao</label>
                <input
                  type="number"
                  min={1}
                  value={options.height}
                  onChange={(event) => updateOption("height", Number(event.target.value) || 0)}
                  className="mt-2 w-full rounded-xl border bg-background px-3 py-2.5 outline-none"
                />
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border bg-muted/30 px-3 py-2">
              <span>Giữ tỷ lệ</span>
              <input
                type="checkbox"
                checked={options.keepRatio}
                onChange={(event) => updateOption("keepRatio", event.target.checked)}
                className="h-4 w-4 accent-pink-500"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-medium text-foreground">Rotate</label>
                <input
                  type="number"
                  min={0}
                  max={360}
                  step={90}
                  value={options.rotate}
                  onChange={(event) => updateOption("rotate", Number(event.target.value) || 0)}
                  className="mt-2 w-full rounded-xl border bg-background px-3 py-2.5 outline-none"
                />
              </div>
              <div>
                <label className="font-medium text-foreground">Giới hạn kích thước</label>
                <input
                  type="number"
                  min={0}
                  value={options.maxDimension}
                  onChange={(event) => updateOption("maxDimension", Number(event.target.value) || 0)}
                  className="mt-2 w-full rounded-xl border bg-background px-3 py-2.5 outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-medium text-foreground">Quick crop presets</label>
                <button type="button" onClick={resetCrop} className="text-xs text-pink-600 hover:text-pink-500">Reset crop</button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="font-medium text-foreground">Crop X</label>
                  <input type="number" min={0} value={options.cropX} onChange={(event) => updateOption("cropX", Number(event.target.value) || 0)} className="mt-2 w-full rounded-xl border bg-background px-3 py-2.5 outline-none" />
                </div>
                <div>
                  <label className="font-medium text-foreground">Crop Y</label>
                  <input type="number" min={0} value={options.cropY} onChange={(event) => updateOption("cropY", Number(event.target.value) || 0)} className="mt-2 w-full rounded-xl border bg-background px-3 py-2.5 outline-none" />
                </div>
                <div>
                  <label className="font-medium text-foreground">Crop Width</label>
                  <input type="number" min={0} value={options.cropWidth} onChange={(event) => updateOption("cropWidth", Number(event.target.value) || 0)} className="mt-2 w-full rounded-xl border bg-background px-3 py-2.5 outline-none" />
                </div>
                <div>
                  <label className="font-medium text-foreground">Crop Height</label>
                  <input type="number" min={0} value={options.cropHeight} onChange={(event) => updateOption("cropHeight", Number(event.target.value) || 0)} className="mt-2 w-full rounded-xl border bg-background px-3 py-2.5 outline-none" />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="font-medium text-foreground">Social media presets</label>
              <div className="flex flex-wrap gap-2">
                {Object.keys(ASPECT_PRESETS).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyAspectPreset(preset)}
                    className="rounded-full border border-pink-200 bg-pink-50 px-2.5 py-1.5 text-xs font-medium text-pink-700 transition hover:border-pink-400 hover:bg-pink-100 dark:border-pink-900 dark:bg-pink-950/30 dark:text-pink-300"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-medium text-foreground">Brightness</label>
                <input type="range" min={-100} max={100} value={options.brightness} onChange={(event) => updateOption("brightness", Number(event.target.value))} className="mt-2 w-full accent-pink-500" />
              </div>
              <div>
                <label className="font-medium text-foreground">Contrast</label>
                <input type="range" min={-100} max={100} value={options.contrast} onChange={(event) => updateOption("contrast", Number(event.target.value))} className="mt-2 w-full accent-pink-500" />
              </div>
              <div>
                <label className="font-medium text-foreground">Saturation</label>
                <input type="range" min={-100} max={100} value={options.saturation} onChange={(event) => updateOption("saturation", Number(event.target.value))} className="mt-2 w-full accent-pink-500" />
              </div>
              <div>
                <label className="font-medium text-foreground">Grayscale</label>
                <input
                  type="checkbox"
                  checked={options.grayscale}
                  onChange={(event) => updateOption("grayscale", event.target.checked)}
                  className="mt-3 h-5 w-5 accent-pink-500"
                />
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border bg-muted/30 px-3 py-2">
              <span>Bỏ metadata EXIF</span>
              <input
                type="checkbox"
                checked={options.stripMetadata}
                onChange={(event) => updateOption("stripMetadata", event.target.checked)}
                className="h-4 w-4 accent-pink-500"
              />
            </label>
          </div>

          {hasInspFile && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <p>File INSP (dual-fisheye) được phát hiện — ảnh sẽ tự động ghép thành ảnh 360° equirectangular (tỷ lệ 2:1).</p>
              <div className="mt-3 flex items-center justify-between">
                <label className="font-medium">Góc nhìn ống kính (FOV)</label>
                <span className="text-xs">{options.fisheyeFov ?? DEFAULT_FISHEYE_FOV}°</span>
              </div>
              <input
                type="range"
                min={180}
                max={230}
                step={1}
                value={options.fisheyeFov ?? DEFAULT_FISHEYE_FOV}
                onChange={(event) => updateOption("fisheyeFov", Number(event.target.value))}
                className="mt-2 w-full accent-amber-500"
              />
              <p className="mt-1 text-xs opacity-80">Chỉnh nhẹ nếu đường nối giữa 2 ống kính bị lệch hoặc lặp hình.</p>
              <div className="mt-3 flex items-center justify-between">
                <label className="font-medium">Làm nét</label>
                <span className="text-xs">{options.fisheyeSharpen ?? DEFAULT_FISHEYE_SHARPEN}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={options.fisheyeSharpen ?? DEFAULT_FISHEYE_SHARPEN}
                onChange={(event) => updateOption("fisheyeSharpen", Number(event.target.value))}
                className="mt-2 w-full accent-amber-500"
              />
              <p className="mt-1 text-xs opacity-80">Để xuất ảnh rõ nhất: định dạng PNG hoặc JPG chất lượng ≥ 0.92, resize mode “Không đổi kích thước”.</p>
            </div>
          )}

          <div className="mt-4 space-y-3 rounded-2xl border bg-muted/30 p-3">
            <label className="font-medium text-foreground">Watermark</label>
            <input
              value={options.watermarkText}
              onChange={(event) => updateOption("watermarkText", event.target.value)}
              placeholder="Nhập chữ watermark"
              className="w-full rounded-xl border bg-background px-3 py-2.5 outline-none"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-medium text-foreground">Độ mờ</label>
                <input type="range" min={0.05} max={0.95} step={0.05} value={options.watermarkOpacity} onChange={(event) => updateOption("watermarkOpacity", Number(event.target.value))} className="mt-2 w-full accent-pink-500" />
              </div>
              <div>
                <label className="font-medium text-foreground">Kích thước</label>
                <input type="range" min={12} max={120} step={2} value={options.watermarkSize} onChange={(event) => updateOption("watermarkSize", Number(event.target.value))} className="mt-2 w-full accent-pink-500" />
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border bg-muted/30 p-3">
            <div className="mb-2 flex items-center justify-between">
              <label className="font-medium text-foreground">Kéo chuột để chọn vùng crop</label>
              <button type="button" onClick={resetCrop} className="text-xs text-pink-600 hover:text-pink-500">Reset</button>
            </div>
            {activeFile ? (
              <div
                ref={cropAreaRef}
                className="relative w-full touch-none select-none overflow-hidden rounded-xl border bg-black/80"
                style={{ aspectRatio: activePreview ? `${activePreview.sourceWidth} / ${activePreview.sourceHeight}` : "16 / 9" }}
                onPointerDown={handleCropPointerDown}
                onPointerMove={handleCropPointerMove}
                onPointerUp={handleCropPointerUp}
                onPointerCancel={handleCropPointerUp}
              >
                {activePreview ? (
                  <Image src={activePreview.url} alt="Crop preview" fill unoptimized draggable={false} className="object-fill" />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-white/70">{hasInspFile ? "Đang ghép ảnh 360°…" : "Đang tải ảnh…"}</div>
                )}
                {appliedCrop && !draggingRect && (
                  <div className="pointer-events-none absolute rounded-sm border-2 border-pink-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" style={appliedCrop}>
                    <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] text-white">{appliedCrop.label}</span>
                  </div>
                )}
                {draggingRect && (
                  <div className="pointer-events-none absolute rounded-md border-2 border-dashed border-white bg-white/10" style={draggingRect} />
                )}
              </div>
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-xl border bg-black/80 text-sm text-muted-foreground">Chưa có ảnh để crop</div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={files.length === 0 || isProcessing}
            className="mt-6 w-full rounded-xl bg-pink-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isProcessing
              ? progress && progress.total > 1
                ? `Đang xử lý ${Math.min(progress.done + 1, progress.total)}/${progress.total}…`
                : "Đang xử lý ảnh..."
              : files.length > 1
                ? `Chạy xử lý ${files.length} ảnh`
                : "Chạy xử lý ảnh"}
          </button>
          {isProcessing && progress && progress.total > 1 && (
            <div className="mt-2 space-y-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-pink-500 transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
              <p className="truncate text-xs text-muted-foreground">{progress.name}</p>
            </div>
          )}

          {error && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{error}</div>}
          {doneMessage && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">{doneMessage}</div>}
        </div>
      </section>

      {results.length > 0 && (
        <section className="mt-8 rounded-3xl border bg-card p-5 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Kết quả xử lý</h2>
              <p className="text-sm text-muted-foreground">Tổng dung lượng: {formatBytes(totalOriginal)} → {formatBytes(totalOutput)}</p>
            </div>
            <button
              type="button"
              onClick={downloadZip}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500"
            >
              <PackageCheck className="h-4 w-4" />
              Tải tất cả ZIP
            </button>
          </div>

          <div className="mt-5 grid gap-4 xl:grid-cols-2">
            {results.map((image) => (
              <article key={image.id} className="overflow-hidden rounded-2xl border bg-muted/30">
                <div className="grid gap-3 p-3 md:grid-cols-2">
                  <div className="overflow-hidden rounded-xl border bg-background">
                    <div className="border-b bg-muted/30 px-2 py-1 text-[11px] font-medium uppercase tracking-[0.15em] text-muted-foreground">Before</div>
                    <Image src={image.sourcePreviewUrl} alt={`Original ${image.originalName}`} width={800} height={600} unoptimized className="h-40 w-full object-cover" />
                  </div>
                  <div className="overflow-hidden rounded-xl border bg-background">
                    <div className="border-b bg-muted/30 px-2 py-1 text-[11px] font-medium uppercase tracking-[0.15em] text-muted-foreground">After</div>
                    <Image src={image.url} alt={image.originalName} width={1200} height={800} unoptimized className="h-40 w-full object-cover" />
                  </div>
                </div>
                <div className="space-y-3 p-4 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-foreground">{image.outputName}</span>
                    <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">{image.mimeType.split("/")[1].toUpperCase()}</span>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                    <span>{image.width} × {image.height}px</span>
                    <span>•</span>
                    <span>{formatBytes(image.originalSize)} → {formatBytes(image.outputSize)}</span>
                    {image.originalSize > 0 && (
                      <span className={image.outputSize <= image.originalSize ? "font-medium text-emerald-600 dark:text-emerald-400" : "font-medium text-amber-600 dark:text-amber-400"}>
                        ({image.outputSize <= image.originalSize ? "-" : "+"}{Math.abs(Math.round((1 - image.outputSize / image.originalSize) * 100))}%)
                      </span>
                    )}
                    {image.thumbnail && (
                      <>
                        <span>•</span>
                        <span>kèm thumbnail</span>
                      </>
                    )}
                  </div>
                  {image.compressionNote && <p className="text-xs text-muted-foreground">{image.compressionNote}</p>}

                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Tên gốc: {image.originalName}</span>
                    <button
                      type="button"
                      onClick={() => downloadFile(image)}
                      className="inline-flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-xs font-medium text-foreground shadow-sm hover:bg-muted dark:bg-slate-900"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Tải xuống
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
