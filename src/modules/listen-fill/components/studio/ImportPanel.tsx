"use client";

/** Import JSON (có kiểm tra & xem trước) và import nhiều file MP3 (tự ghép theo tên file). */
import { useState } from "react";
import { CheckCircle2, FileJson, FileAudio, Upload, XCircle } from "lucide-react";
import { importable, matchAudioFiles, planImport, type ImportPlan } from "../../services/import-export";
import { isAudioFile, putAudio, readAudioDuration } from "../../services/drafts";
import type { Lesson } from "../../types/lesson";

type Props = {
  library: Lesson[];
  onImportLessons: (lessons: Lesson[]) => Promise<void>;
  onAssignAudio: (assignments: Array<{ lessonId: string; key: string }>) => Promise<void>;
};

export function ImportPanel({ library, onImportLessons, onAssignAudio }: Props) {
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [fileName, setFileName] = useState("");
  const [overwrite, setOverwrite] = useState(false);
  const [jsonMessage, setJsonMessage] = useState<string | null>(null);
  const [audioFiles, setAudioFiles] = useState<File[]>([]);
  const [assign, setAssign] = useState<Record<string, string>>({});
  const [audioMessage, setAudioMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const existingIds = new Set(library.map((l) => l.id));
  const readJson = async (file: File) => {
    setJsonMessage(null);
    if (!/\.json$/i.test(file.name) && file.type !== "application/json") return setJsonMessage("Chỉ nhận file .json");
    if (file.size > 20 * 1024 * 1024) return setJsonMessage("File JSON lớn hơn 20 MB — hãy chia nhỏ theo ngôn ngữ.");
    setFileName(file.name);
    setPlan(planImport(await file.text(), existingIds));
  };

  const toImport = plan ? importable(plan, overwrite) : [];
  const validCount = plan?.items.filter((i) => i.lesson).length ?? 0;

  const doImport = async () => {
    setBusy(true);
    try {
      await onImportLessons(toImport);
      setJsonMessage(`Đã nhập ${toImport.length} bài vào bản nháp.`);
      setPlan(null);
    } catch (e) {
      setJsonMessage(e instanceof Error ? e.message : "Nhập thất bại.");
    } finally {
      setBusy(false);
    }
  };

  const pickAudio = (files: FileList | null) => {
    const list = Array.from(files ?? []);
    const rejected = list.filter((f) => !isAudioFile(f));
    const accepted = list.filter(isAudioFile);
    setAudioFiles(accepted);
    const { matches } = matchAudioFiles(accepted.map((f) => f.name), library);
    setAssign(Object.fromEntries(matches.map((m) => [m.fileName, m.lessonId ?? ""])));
    setAudioMessage(rejected.length ? `Bỏ qua ${rejected.length} file không phải MP3/WAV: ${rejected.map((f) => f.name).join(", ")}` : null);
  };

  const audioPlan = matchAudioFiles(audioFiles.map((f) => f.name), library);
  const assignedLessons = Object.values(assign).filter(Boolean);
  const conflicts = new Set(assignedLessons.filter((id, i) => assignedLessons.indexOf(id) !== i));

  const saveAudio = async () => {
    setBusy(true);
    try {
      const result: Array<{ lessonId: string; key: string }> = [];
      for (const file of audioFiles) {
        const lessonId = assign[file.name];
        if (!lessonId) continue;
        const key = `${lessonId}-${Date.now()}-${result.length}`;
        await putAudio({ key, name: file.name, type: file.type || "audio/mpeg", size: file.size, duration: await readAudioDuration(file), lessonId, blob: file, addedAt: new Date().toISOString() });
        result.push({ lessonId, key });
      }
      await onAssignAudio(result);
      setAudioMessage(`Đã gán ${result.length} file audio. Các bài liên quan được lưu thành bản nháp.`);
      setAudioFiles([]);
      setAssign({});
    } catch (e) {
      setAudioMessage(e instanceof Error ? `Không lưu được audio: ${e.message}` : "Không lưu được audio.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="rounded-2xl border bg-card p-4 shadow-xs">
        <h3 className="flex items-center gap-2 font-semibold">
          <FileJson className="h-4 w-4 text-violet-500" /> Nhập bài học từ JSON
        </h3>
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files[0];
            if (file) readJson(file);
          }}
          className={`mt-3 flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed p-6 text-center text-sm ${dragOver ? "border-violet-500 bg-violet-50 dark:bg-violet-950/30" : "text-muted-foreground"}`}
        >
          <Upload className="h-5 w-5" />
          Kéo thả hoặc bấm để chọn file .json
          <span className="text-xs">Một bài, một mảng bài, hoặc {"{ \"lessons\": [...] }"} (đúng định dạng file xuất ra)</span>
          <input type="file" accept=".json,application/json" className="hidden" onChange={(e) => e.target.files?.[0] && readJson(e.target.files[0])} />
        </label>
        {jsonMessage && <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm">{jsonMessage}</p>}

        {plan && (
          <div className="mt-4 space-y-3">
            {plan.error ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{plan.error}</p>
            ) : (
              <>
                <p className="text-sm">
                  <b>{fileName}</b>: {plan.items.length} bài · <span className="text-emerald-600">{validCount} hợp lệ</span> · <span className="text-red-600">{plan.items.length - validCount} lỗi</span> · {plan.items.filter((i) => i.duplicate).length} trùng ID với thư viện
                </p>
                <ul className="max-h-80 space-y-1.5 overflow-y-auto">
                  {plan.items.map((item) => (
                    <li key={item.index} className="rounded-lg border p-2 text-sm">
                      <div className="flex items-center gap-2">
                        {item.lesson ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="h-4 w-4 shrink-0 text-red-600" />}
                        <span className="font-medium">#{item.index + 1}</span>
                        <span className="truncate">{item.title ?? "(không có tên)"}</span>
                        <code className="ml-auto text-xs text-muted-foreground">{item.id ?? "—"}</code>
                        {item.duplicate && <span className="rounded bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200">TRÙNG ID</span>}
                        {item.duplicateInFile && <span className="rounded bg-red-100 px-1.5 text-[10px] font-semibold text-red-700 dark:bg-red-950 dark:text-red-200">TRÙNG TRONG FILE</span>}
                      </div>
                      {item.issues.length > 0 && (
                        <ul className="mt-1 list-disc pl-8 text-xs text-red-600">
                          {item.issues.slice(0, 8).map((issue) => (
                            <li key={issue.path + issue.message}>
                              {issue.path}: {issue.message}
                            </li>
                          ))}
                          {item.issues.length > 8 && <li>… và {item.issues.length - 8} lỗi khác</li>}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="radio" name="dup" checked={!overwrite} onChange={() => setOverwrite(false)} className="accent-violet-600" /> Bỏ qua bài trùng ID
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" name="dup" checked={overwrite} onChange={() => setOverwrite(true)} className="accent-violet-600" /> Ghi đè bài trùng ID
                  </label>
                  <button type="button" onClick={doImport} disabled={busy || toImport.length === 0} className="ml-auto rounded-lg bg-violet-600 px-3 py-1.5 font-semibold text-white disabled:opacity-40">
                    Nhập {toImport.length} bài vào bản nháp
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">Bài có lỗi dữ liệu không được nhập. Bài nhập vào ở trạng thái Nháp để bạn kiểm tra lại.</p>
              </>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-card p-4 shadow-xs">
        <h3 className="flex items-center gap-2 font-semibold">
          <FileAudio className="h-4 w-4 text-violet-500" /> Nhập nhiều file MP3
        </h3>
        <label className="mt-3 flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed p-6 text-center text-sm text-muted-foreground">
          <Upload className="h-5 w-5" />
          Chọn một hoặc nhiều file MP3 / WAV
          <span className="text-xs">Tự ghép khi tên file trùng ID bài (vd. hotel-001.mp3) hoặc bắt đầu bằng ID (hotel-001-v2.mp3)</span>
          <input type="file" multiple accept=".mp3,.wav,audio/mpeg,audio/wav" className="hidden" onChange={(e) => pickAudio(e.target.files)} />
        </label>
        {audioMessage && <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm">{audioMessage}</p>}
        {audioFiles.length > 0 && (
          <div className="mt-4 space-y-2">
            {audioPlan.duplicates.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">File trùng tên: {audioPlan.duplicates.join(", ")}</p>}
            <ul className="max-h-72 space-y-1.5 overflow-y-auto">
              {audioFiles.map((file) => {
                const match = audioPlan.matches.find((m) => m.fileName === file.name);
                const lessonId = assign[file.name] ?? "";
                return (
                  <li key={file.name + file.size} className="flex flex-wrap items-center gap-2 rounded-lg border p-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="text-xs text-muted-foreground">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
                    <select value={lessonId} onChange={(e) => setAssign((a) => ({ ...a, [file.name]: e.target.value }))} className={`max-w-[14rem] rounded-lg border bg-background px-2 py-1 text-xs ${conflicts.has(lessonId) ? "border-red-500" : ""}`}>
                      <option value="">— Chưa gán —</option>
                      {library.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.id} · {l.title}
                        </option>
                      ))}
                    </select>
                    <span className={`w-full text-[11px] ${lessonId ? "text-emerald-600" : "text-amber-700 dark:text-amber-300"}`}>{lessonId ? (lessonId === match?.lessonId ? match.reason : "Gán thủ công") : "Chưa được gán — sẽ bị bỏ qua"}</span>
                  </li>
                );
              })}
            </ul>
            {conflicts.size > 0 && <p className="text-xs text-red-600">Nhiều file đang gán cho cùng một bài ({[...conflicts].join(", ")}) — file sau sẽ thay file trước.</p>}
            {audioPlan.lessonsWithoutAudio.length > 0 && <p className="text-xs text-muted-foreground">Bài chế độ MP3 vẫn chưa có audio: {audioPlan.lessonsWithoutAudio.join(", ")}</p>}
            <button type="button" onClick={saveAudio} disabled={busy || assignedLessons.length === 0} className="rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">
              Lưu & gán {assignedLessons.length} file
            </button>
            <p className="text-xs text-muted-foreground">File được lưu tạm trong trình duyệt này (IndexedDB) — chưa lên website cho tới khi bạn xuất gói và deploy.</p>
          </div>
        )}
      </section>
    </div>
  );
}
