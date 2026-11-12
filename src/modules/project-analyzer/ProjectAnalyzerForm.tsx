"use client";

import { useState } from "react";
import type { ProjectAnalysisReport } from "@/modules/project-analyzer/service";

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
      <p className="mt-2 text-lg font-semibold text-foreground">{value}</p>
    </div>
  );
}

export function ProjectAnalyzerForm({ maxUploadMb, allowGitUrl }: { maxUploadMb: number; allowGitUrl: boolean }) {
  const [repoUrl, setRepoUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProjectAnalysisReport | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const formData = new FormData();
      if (repoUrl.trim()) formData.set("repoUrl", repoUrl.trim());
      if (file) formData.set("zip", file);

      const response = await fetch("/api/project-analyzer/analyze", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as { ok?: boolean; message?: string; report?: ProjectAnalysisReport };
      if (!response.ok || !payload.report) {
        throw new Error(payload.message ?? "Không thể phân tích project");
      }

      setResult(payload.report);
      try {
        window.localStorage.setItem("project-analyzer-last-report", JSON.stringify(payload.report));
      } catch {
        // Báo cáo quá lớn hoặc trình duyệt chặn lưu trữ: vẫn hiển thị kết quả, chỉ không mở lại được ở trang Báo cáo.
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Vui lòng kiểm tra lại URL hoặc file ZIP");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">
      <section className="rounded-2xl border bg-gradient-to-br from-cyan-500/10 via-sky-500/5 to-violet-500/10 p-6">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-cyan-700 dark:text-cyan-300">Phân tích dự án</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Phân tích source code tự động</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Nhập GitHub public repository URL hoặc tải lên ZIP chứa source code. Hệ thống chỉ phân tích tĩnh theo cấu trúc, manifest và file nguồn, không chạy mã hoặc dùng AI.
        </p>
      </section>

      <section className="mt-8 rounded-2xl border bg-card p-5 shadow-sm">
        <form className="grid gap-5" onSubmit={handleSubmit}>
          {allowGitUrl && <div className="grid gap-2">
            <label htmlFor="repoUrl" className="text-sm font-medium text-foreground">Git repository URL</label>
            <input
              id="repoUrl"
              value={repoUrl}
              onChange={(event) => setRepoUrl(event.target.value)}
              placeholder="https://github.com/username/project"
              className="w-full rounded-xl border bg-background px-3 py-2.5 text-sm outline-none ring-0 transition focus:border-cyan-500"
            />
          </div>}

          <div className="grid gap-2">
            <label htmlFor="zipUpload" className="text-sm font-medium text-foreground">{allowGitUrl ? "Hoặc upload ZIP" : "Upload ZIP source code"}</label>
            <input
              id="zipUpload"
              type="file"
              accept=".zip"
              onChange={(event) => {
                const next = event.target.files?.[0] ?? null;
                if (next && next.size > maxUploadMb * 1024 * 1024) {
                  setError(`File ZIP lớn hơn ${maxUploadMb} MB. Hãy nén riêng phần source cần phân tích (bỏ node_modules, build, ảnh...).`);
                  event.target.value = "";
                  setFile(null);
                  return;
                }
                setError(null);
                setFile(next);
              }}
              className="block w-full rounded-xl border border-dashed bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-cyan-500 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
            />
            <p className="text-xs text-muted-foreground">Tối đa {maxUploadMb} MB và chỉ phân tích các file nằm trong phạm vi hợp lệ.</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading || (!repoUrl.trim() && !file)}
              className="rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Đang phân tích..." : "Bắt đầu phân tích"}
            </button>
            {file && <span className="text-sm text-muted-foreground">Đã chọn: {file.name}</span>}
          </div>
        </form>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
            {error}
          </div>
        )}
      </section>

      {result && (
        <div className="mt-8 space-y-8">
          <section className="grid gap-4 md:grid-cols-4">
            <InfoCard label="Dự án" value={result.summary.projectName} />
            <InfoCard label="Files" value={String(result.summary.totalFiles)} />
            <InfoCard label="Dung lượng" value={`${Math.ceil(result.summary.sourceBytes / 1024)} KB`} />
            <InfoCard label="Trạng thái" value={result.summary.status === "OK" ? "Hoàn tất" : "Một phần"} />
          </section>

          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Tổng quan</h2>
            <p className="mt-2 text-sm text-muted-foreground">{result.summary.note}</p>
            <div className="mt-4 grid gap-4 lg:grid-cols-4">
              <div className="rounded-xl border bg-muted/30 p-4">
                <h3 className="font-medium">Ngôn ngữ</h3>
                <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                  {result.technology.languages.map((item) => (
                    <li key={item.name}>• {item.name}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border bg-muted/30 p-4">
                <h3 className="font-medium">Framework</h3>
                <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                  {result.technology.frameworks.map((item) => (
                    <li key={item.name}>• {item.name}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border bg-muted/30 p-4">
                <h3 className="font-medium">Package manager</h3>
                <p className="mt-3 text-sm text-muted-foreground">{result.technology.packageManager ?? "Không xác định"}</p>
              </div>

              <div className="rounded-xl border bg-muted/30 p-4">
                <h3 className="font-medium">Runtime</h3>
                <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                  {(result.technology.runtime.length ? result.technology.runtime : ["Không xác định"]).map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border bg-card p-5 shadow-sm">
              <h2 className="text-lg font-semibold">Dependencies</h2>
              <ul className="mt-4 space-y-2 text-sm">
                {result.technology.dependencies.slice(0, 12).map((item) => (
                  <li key={`${item.name}-${item.scope}`} className="flex items-center justify-between rounded-lg bg-muted/30 px-3 py-2">
                    <span>{item.name}</span>
                    <span className="text-muted-foreground">{item.version}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border bg-card p-5 shadow-sm">
              <h2 className="text-lg font-semibold">Database</h2>
              <p className="mt-2 text-sm text-muted-foreground">Provider: {result.database.provider ?? "Không xác định"}</p>
              <ul className="mt-4 space-y-2 text-sm">
                {result.database.tables.length === 0 ? (
                  <li className="text-muted-foreground">Không phát hiện bảng dữ liệu rõ ràng.</li>
                ) : (
                  result.database.tables.slice(0, 10).map((table) => (
                    <li key={table.name} className="rounded-lg border bg-muted/30 px-3 py-2">
                      <div className="font-medium">{table.name}</div>
                      <div className="text-muted-foreground">{table.columns.join(", ") || "Không có cột được trích xuất"}</div>
                      {table.relations.length > 0 && <div className="mt-1 text-xs text-cyan-700 dark:text-cyan-300">Liên hệ: {table.relations.join(", ")}</div>}
                    </li>
                  ))
                )}
              </ul>
              {result.database.relations.length > 0 && (
                <div className="mt-4 rounded-lg border border-cyan-200 bg-cyan-50 p-3 text-xs text-cyan-900 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-200">
                  Quan hệ: {result.database.relations.join("; ")}
                </div>
              )}
            </div>
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border bg-card p-5 shadow-sm">
              <h2 className="text-lg font-semibold">API routes</h2>
              <ul className="mt-4 space-y-2 text-sm">
                {result.api.routes.length === 0 ? (
                  <li className="text-muted-foreground">Không trích xuất endpoint nào từ file route hoặc controller.</li>
                ) : (
                  result.api.routes.map((route) => (
                    <li key={`${route.method}-${route.path}`} className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2">
                      <span>
                        <span className="font-medium text-cyan-700 dark:text-cyan-300">{route.method}</span> {route.path}
                      </span>
                      <span className="text-muted-foreground">{route.file}</span>
                    </li>
                  ))
                )}
              </ul>
            </div>

            <div className="rounded-2xl border bg-card p-5 shadow-sm">
              <h2 className="text-lg font-semibold">Frontend routes</h2>
              <ul className="mt-4 space-y-2 text-sm">
                {result.api.frontendRoutes.length === 0 ? (
                  <li className="text-muted-foreground">Không phát hiện route UI rõ ràng.</li>
                ) : (
                  result.api.frontendRoutes.map((route) => (
                    <li key={`${route.path}-${route.file}`} className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2">
                      <span className="font-medium text-violet-700 dark:text-violet-300">{route.path}</span>
                      <span className="text-muted-foreground">{route.kind}</span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border bg-card p-5 shadow-sm">
              <h2 className="text-lg font-semibold">Module & architecture</h2>
              <div className="mt-4 space-y-3 text-sm">
                <div>
                  <p className="font-medium">Top-level folders</p>
                  <p className="mt-1 text-muted-foreground">{result.structure.topLevel.join(", ") || "Không xác định"}</p>
                </div>
                <div>
                  <p className="font-medium">Entry points</p>
                  <p className="mt-1 text-muted-foreground">{result.structure.entryPoints.join(", ") || "Không xác định"}</p>
                </div>
                <div>
                  <p className="font-medium">Services layer</p>
                  <p className="mt-1 text-muted-foreground">{result.structure.serviceLayers.join(", ") || "Không xác định"}</p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border bg-card p-5 shadow-sm">
              <h2 className="text-lg font-semibold">Static module relations</h2>
              <ul className="mt-4 space-y-2 text-sm">
                {result.structure.relationships.length === 0 ? (
                  <li className="text-muted-foreground">Không phát hiện quan hệ import rõ ràng.</li>
                ) : (
                  result.structure.relationships.slice(0, 10).map((rel, index) => (
                    <li key={`${rel.from}-${rel.to}-${index}`} className="rounded-lg border bg-muted/30 px-3 py-2">
                      {rel.from} → {rel.to} ({rel.kind})
                    </li>
                  ))
                )}
              </ul>
            </div>
          </section>

          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Cảnh báo & giới hạn</h2>
            {result.warnings.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Không có cảnh báo nào.</p>
            ) : (
              <ul className="mt-4 space-y-2 text-sm">
                {result.warnings.map((warning) => (
                  <li key={warning.code} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                    {warning.message}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
