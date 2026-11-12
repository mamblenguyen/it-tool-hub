"use client";

import { useEffect, useRef, useState } from "react";
import { FileUp, X } from "lucide-react";
import { cn } from "@/core/utils";

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

/**
 * Visible file picker: dashed drop area with drag & drop, shows the chosen file(s) and checks
 * type and size in the browser. It renders a real <input type="file" name=...>, so it submits
 * with the surrounding <form> like any file input (the server validates again).
 * With `multiple` several files can be chosen at once; `onFiles` reports the current valid list.
 */
export function FileDropzone({ id, name, accept, extensions, maxBytes, required, title, hint, multiple, onFiles }: {
  id: string;
  name: string;
  accept: string;
  /** Allowed extensions, lower-case with dot, e.g. [".json", ".yaml"]. */
  extensions: string[];
  maxBytes: number;
  required?: boolean;
  title: string;
  hint?: string;
  multiple?: boolean;
  onFiles?: (files: File[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);

  // The surrounding form is reset after a successful submit: clear our display as well.
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const onReset = () => {
      setFiles([]);
      setErrors([]);
      onFiles?.([]);
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [onFiles]);

  function problem(f: File): string | null {
    const lower = f.name.toLowerCase();
    if (!extensions.some((ext) => lower.endsWith(ext))) return `${f.name}: chỉ nhận file ${extensions.join(", ")}.`;
    if (f.size === 0) return `${f.name}: file rỗng.`;
    if (f.size > maxBytes) return `${f.name}: quá lớn (${formatSize(f.size)}), tối đa ${formatSize(maxBytes)}.`;
    return null;
  }

  /** Keeps the real <input> in sync so a normal form submit still carries the files. */
  function commit(next: File[], errs: string[]) {
    if (inputRef.current) {
      const dt = new DataTransfer();
      next.forEach((f) => dt.items.add(f));
      inputRef.current.files = dt.files;
    }
    setFiles(next);
    setErrors(errs);
    onFiles?.(next);
  }

  function add(incoming: File[]) {
    if (incoming.length === 0) return;
    const errs: string[] = [];
    const ok: File[] = [];
    for (const f of incoming) {
      const p = problem(f);
      if (p) errs.push(p);
      else ok.push(f);
    }
    if (!multiple) return commit(ok.slice(0, 1), errs);
    const merged = [...files];
    for (const f of ok) if (!merged.some((m) => sameFile(m, f))) merged.push(f);
    commit(merged, errs);
  }

  const single = files[0];

  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{title}</p>
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          add(Array.from(e.dataTransfer.files ?? []));
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-muted/40 px-6 py-8 text-center transition-colors hover:border-primary hover:bg-muted focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40",
          dragging && "border-primary bg-accent",
          files.length > 0 && "border-solid border-emerald-500/60 bg-emerald-500/5",
          errors.length > 0 && files.length === 0 && "border-destructive/60",
        )}
      >
        <FileUp className={cn("size-8", files.length ? "text-emerald-600" : "text-muted-foreground")} aria-hidden />
        {files.length > 0 ? (
          multiple ? (
            <>
              <span className="text-sm font-medium">Đã chọn {files.length} file</span>
              <span className="text-xs text-muted-foreground">Bấm hoặc kéo thả để thêm file</span>
            </>
          ) : (
            <>
              <span className="max-w-full break-all text-sm font-medium">{single.name}</span>
              <span className="text-xs text-muted-foreground">{formatSize(single.size)} · bấm để chọn file khác</span>
            </>
          )
        ) : (
          <>
            <span className="text-sm font-medium">
              {multiple ? "Kéo thả nhiều file vào đây hoặc " : "Kéo thả file vào đây hoặc "}
              <span className="text-primary underline underline-offset-2">{multiple ? "bấm để chọn nhiều file" : "bấm để chọn file"}</span>
            </span>
            {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
          </>
        )}
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="file"
          accept={accept}
          multiple={multiple}
          required={required}
          className="sr-only"
          onChange={(e) => {
            add(Array.from(e.target.files ?? []));
          }}
        />
      </label>
      {files.length > 0 && !multiple && (
        <button type="button" onClick={() => commit([], [])} className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <X className="size-3" /> Bỏ chọn file
        </button>
      )}
      {files.length > 0 && multiple && (
        <div className="space-y-1">
          <ul className="max-h-48 divide-y overflow-y-auto rounded-md border text-xs">
            {files.map((f) => (
              <li key={`${f.name}-${f.size}-${f.lastModified}`} className="flex items-center gap-2 px-2 py-1">
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <span className="text-muted-foreground">{formatSize(f.size)}</span>
                <button type="button" aria-label={`Bỏ ${f.name}`} onClick={() => commit(files.filter((x) => x !== f), errors)} className="cursor-pointer text-muted-foreground hover:text-foreground">
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => commit([], [])} className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
            Bỏ chọn tất cả
          </button>
        </div>
      )}
      {errors.length > 0 && (
        <ul role="alert" className="space-y-0.5 text-xs text-destructive">
          {errors.slice(0, 5).map((e) => <li key={e}>{e}</li>)}
          {errors.length > 5 && <li>… và {errors.length - 5} file khác không hợp lệ.</li>}
        </ul>
      )}
    </div>
  );
}
