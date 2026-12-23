"use client";

import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { importOpenApi } from "@/modules/docs/actions/api-reference";
import { Button } from "@/components/ui/button";
import { FileDropzone } from "@/components/ui/file-dropzone";
import { formatMb } from "@/modules/docs/lib/import-limits";
import { ChangeBadges } from "@/modules/docs/components/docs/change-badge";
import { MethodBadge } from "@/modules/docs/components/docs/method-badge";

type Change = { method: string; path: string; title: string; kind: "NEW" | "UPDATED" | "DEPRECATED" | "REMOVED"; version: string; breaking: boolean; notes: string[] };
type Summary = {
  mode: string; groups: number; created: number; updated: number; unchanged?: number; skipped: number;
  breaking?: number; deprecated?: number; removed?: number; schemas: number; servers: number; changes?: Change[]; firstLoad?: boolean;
};
type FileResult = { name: string; summary?: Summary; error?: string };

const MODES = [
  { value: "merge_update", label: "Thêm mới và cập nhật endpoint trùng", hint: "Module lấy theo tag, phiên bản lấy theo x-version hoặc info.version. Endpoint chưa có được thêm (nhãn Mới). Endpoint đã có (cùng Method + Path): nội dung khác thì tạo phiên bản mới, bản cũ được lưu để xem lại và thay đổi được liệt kê tự động; nội dung giống hệt thì giữ nguyên. Slug, module, thứ tự, trạng thái hiển thị và ví dụ code viết tay giữ nguyên." },
  { value: "merge_skip", label: "Chỉ thêm endpoint mới (bỏ qua endpoint trùng)", hint: "Giữ nguyên mọi thứ đã có, kể cả khi file có endpoint trùng Method + Path. Chỉ thêm những endpoint và schema chưa tồn tại." },
  { value: "replace", label: "Thay thế toàn bộ phiên bản", hint: "XÓA mọi nhóm, endpoint và schema hiện có của phiên bản này rồi nạp lại từ file. Các chỉnh sửa tay sẽ mất. Khi chọn nhiều file, chỉ file đầu tiên thay thế; các file sau được thêm vào." },
] as const;

const byName = (a: File, b: File) => a.name.localeCompare(b.name, "vi", { numeric: true });

/**
 * Gzips a file in the browser before upload: OpenAPI YAML/JSON shrinks ~8-10×, so files far above the ~4.5MB
 * request limit of the hosting platform still go through. Browsers without CompressionStream send it as is.
 */
async function gzip(file: File): Promise<File> {
  if (typeof CompressionStream === "undefined") return file;
  const blob = await new Response(file.stream().pipeThrough(new CompressionStream("gzip"))).blob();
  return new File([blob], file.name, { type: "application/gzip" });
}

export function ImportForm({ versionId, groupId, maxBytes }: { versionId: string; groupId?: string; maxBytes: number }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [mode, setMode] = useState<string>("merge_update");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const [results, setResults] = useState<FileResult[] | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const modes = groupId ? MODES.filter((m) => m.value !== "replace") : MODES;
  const hint = groupId
    ? mode === "merge_update"
      ? "Endpoint trong file được thêm vào nhóm này (nhãn Mới); nếu nhóm này đã có cùng Method + Path và nội dung khác thì tạo phiên bản mới, bản cũ được lưu lại. Các nhóm khác không bị thay đổi, schema đã có được giữ nguyên."
      : "Chỉ thêm endpoint chưa có trong nhóm này (so theo Method + Path) và schema chưa tồn tại. Các nhóm khác không bị thay đổi."
    : modes.find((m) => m.value === mode)?.hint;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (files.length === 0) return setFormError("Vui lòng chọn ít nhất một file.");
    if (mode === "replace" && !window.confirm("Chế độ này sẽ XÓA toàn bộ nhóm, endpoint và schema hiện có của phiên bản. Tiếp tục?")) return;
    setBusy(true);
    setFormError(null);
    setResults(null);
    const ordered = [...files].sort(byName);
    const out: FileResult[] = [];
    // A batch that starts on an empty version is one base load: the files after the first are not "new" either.
    let batchFirstLoad = false;
    // One request per file, so a big batch is never limited by the single-request time limit.
    for (let i = 0; i < ordered.length; i++) {
      const f = ordered[i];
      setProgress({ done: i, total: ordered.length, current: f.name });
      const fd = new FormData();
      fd.set("versionId", versionId);
      fd.set("mode", mode === "replace" && i > 0 ? "merge_update" : mode);
      fd.set("file", await gzip(f));
      if (groupId) fd.set("groupId", groupId);
      if (batchFirstLoad) fd.set("continueFirstLoad", "1");
      try {
        const res = await importOpenApi(fd);
        out.push(res.ok ? { name: f.name, summary: res.data as Summary } : { name: f.name, error: res.error.message });
        if (i === 0 && res.ok && (res.data as Summary).firstLoad) batchFirstLoad = true;
      } catch {
        out.push({ name: f.name, error: "Không gửi được yêu cầu tới máy chủ." });
      }
    }
    setProgress(null);
    setResults(out);
    setBusy(false);
    if (out.every((r) => !r.error)) formRef.current?.reset();
    // A replace wipes the whole version: never leave it selected for the next file.
    if (mode === "replace" && out.some((r) => r.summary)) setMode("merge_update");
    router.refresh();
  }

  const ok = results?.filter((r) => r.summary) ?? [];
  const failed = results?.filter((r) => r.error) ?? [];
  const sum = (k: "created" | "updated" | "unchanged" | "skipped" | "schemas" | "breaking") => ok.reduce((n, r) => n + (r.summary?.[k] ?? 0), 0);
  const changes = ok.flatMap((r) => r.summary?.changes ?? []);

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-3">
      {groupId && <p className="text-xs text-muted-foreground">Mọi endpoint trong file sẽ được đưa vào <strong>nhóm này</strong>, bỏ qua phần tags của file. Các nhóm khác giữ nguyên.</p>}
      <p className="text-xs"><Link href="/docs/manage/import-guide" className="text-primary hover:underline">Xem hướng dẫn và tải file mẫu →</Link></p>
      <FileDropzone
        id={groupId ? `openapi-file-${groupId}` : "openapi-file"}
        name="file"
        multiple
        onFiles={setFiles}
        accept=".json,.yaml,.yml,application/json"
        extensions={[".json", ".yaml", ".yml"]}
        maxBytes={maxBytes}
        title="File mô tả API"
        hint={`Chọn một hoặc nhiều file · OpenAPI 3.x hoặc Swagger 2.0 · .json, .yaml, .yml · mỗi file tối đa ${formatMb(maxBytes)}`}
      />
      <fieldset className="space-y-1">
        <legend className="mb-1 text-sm font-medium">Cách import</legend>
        {modes.map((m) => (
          <label key={m.value} className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="radio" name="mode" value={m.value} checked={mode === m.value} onChange={() => setMode(m.value)} className="mt-1" />
            <span className={m.value === "replace" ? "text-destructive" : ""}>{m.label}</span>
          </label>
        ))}
        {hint && <p className="pt-1 text-xs text-muted-foreground">{hint}</p>}
      </fieldset>

      {formError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">{formError}</p>}

      {progress && (
        <div role="status" className="space-y-1 rounded-md border p-2 text-sm">
          <p>Đang import <strong>{progress.done + 1}/{progress.total}</strong> — <span className="break-all text-muted-foreground">{progress.current}</span></p>
          <div className="h-1.5 overflow-hidden rounded bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
        </div>
      )}

      {results && (
        <div role="status" className="space-y-2 text-sm">
          {ok.length > 0 && (
            <p className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-2">
              Import xong <strong>{ok.length}</strong> file: <strong>{sum("created")}</strong> endpoint mới, <strong>{sum("updated")}</strong> cập nhật (phiên bản mới),{" "}
              <strong>{sum("unchanged")}</strong> không đổi, <strong>{sum("skipped")}</strong> bỏ qua · {sum("schemas")} schema.
              {sum("breaking") > 0 && <span className="mt-1 block font-medium text-red-700 dark:text-red-300">⚠ {sum("breaking")} endpoint có thay đổi breaking: báo FE kiểm tra.</span>}
            </p>
          )}
          {changes.length > 0 && (
            <details open={changes.length <= 10} className="rounded-md border">
              <summary className="cursor-pointer px-2 py-1.5 text-sm font-medium">Chi tiết thay đổi ({changes.length})</summary>
              <ul className="max-h-96 divide-y overflow-y-auto border-t text-xs">
                {changes.map((c, i) => (
                  <li key={i} className="space-y-1 p-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ChangeBadges kind={c.kind} breaking={c.breaking} />
                      <MethodBadge method={c.method} />
                      <code className="font-mono">{c.path}</code>
                      <span className="font-mono text-muted-foreground">v{c.version.replace(/^v/i, "")}</span>
                    </div>
                    <p className="text-muted-foreground">{c.title}</p>
                    {c.notes.length > 0 && <ul className="list-disc space-y-0.5 pl-5">{c.notes.map((n, j) => <li key={j}>{n}</li>)}</ul>}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {failed.length > 0 && (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-destructive">
              <p className="font-medium">{failed.length} file lỗi:</p>
              <ul className="mt-1 list-disc pl-5 text-xs">{failed.map((r) => <li key={r.name}><strong>{r.name}</strong>: {r.error}</li>)}</ul>
            </div>
          )}
        </div>
      )}

      <Button type="submit" disabled={busy || files.length === 0}>
        {busy && <Loader2 className="size-4 animate-spin" />} {files.length > 1 ? `Import ${files.length} file` : "Import"}
      </Button>
    </form>
  );
}
