"use client";

/** Xuất JSON (chọn bài / lọc) và gói ZIP xuất bản (lessons + audio + manifest + README). */
import { useMemo, useState } from "react";
import { Download, FileArchive, FileJson } from "lucide-react";
import { buildPackage, createZip, downloadJson, triggerDownload, type AudioBlob } from "../../services/import-export";
import { getAudio, type StoredAudio } from "../../services/drafts";
import { LANGUAGES, LEVELS, type LanguageCode, type Lesson } from "../../types/lesson";

const LARGE_ZIP = 100 * 1024 * 1024;
const fmt = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

export function ExportPanel({ library, audio }: { library: Lesson[]; audio: StoredAudio[] }) {
  const [filters, setFilters] = useState({ language: "", level: "", category: "", status: "" });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [onlyPublished, setOnlyPublished] = useState(true);
  const [excludeDemo, setExcludeDemo] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);

  const categories = useMemo(() => [...new Set(library.map((l) => l.category))].sort(), [library]);
  const filtered = library.filter(
    (l) => (!filters.language || l.language === filters.language) && (!filters.level || l.level === filters.level) && (!filters.category || l.category === filters.category) && (!filters.status || l.status === filters.status),
  );
  const packageLessons = library.filter((l) => (!onlyPublished || l.status === "published") && (!excludeDemo || !l.demo));
  const audioSize = (lessons: Lesson[]) =>
    lessons.reduce((sum, l) => {
      const key = l.audio.src?.startsWith("idb:") ? l.audio.src.slice(4) : null;
      return sum + (key ? (audio.find((a) => a.key === key)?.size ?? 0) : 0);
    }, 0);
  const packageAudioBytes = audioSize(packageLessons);

  const exportJson = (lessons: Lesson[], name: string) => {
    if (lessons.length === 0) return setMessage({ tone: "warn", text: "Chưa chọn bài nào." });
    downloadJson(lessons, name);
    const draftAudio = lessons.filter((l) => l.audio.src?.startsWith("idb:")).length;
    setMessage({ tone: "ok", text: `Đã xuất ${lessons.length} bài ra ${name}.${draftAudio ? ` Lưu ý: ${draftAudio} bài dùng audio nháp (idb:…) — file JSON không chứa audio; hãy dùng gói ZIP để mang theo audio.` : ""}` });
  };

  const exportZip = async (content: "full" | "json" | "audio") => {
    setBusy(content);
    setMessage(null);
    try {
      const blobs = new Map<string, AudioBlob>();
      if (content !== "json") {
        for (const lesson of packageLessons) {
          if (!lesson.audio.src?.startsWith("idb:")) continue;
          const stored = await getAudio(lesson.audio.src.slice(4));
          if (stored) blobs.set(stored.key, { name: stored.name, type: stored.type, blob: stored.blob });
        }
      } else {
        // Chỉ JSON: vẫn cần biết tên file audio để đường dẫn trong bài đúng.
        for (const a of audio) blobs.set(a.key, { name: a.name, type: a.type, blob: new Blob([]) });
      }
      const pkg = buildPackage(packageLessons, blobs, { onlyPublished: false });
      const files = pkg.files.filter((f) => (content === "full" ? true : content === "json" ? !f.path.startsWith("audio/") : f.path.startsWith("audio/")));
      if (content === "audio" && files.length === 0) {
        setMessage({ tone: "warn", text: "Không có file audio nháp nào cần xuất." });
        return;
      }
      const zip = await createZip(files);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerDownload(zip, `listen-fill-${content === "full" ? "export" : content}-${stamp}.zip`);
      setMessage({
        tone: pkg.warnings.length ? "warn" : "ok",
        text: `Đã tạo ${fmt(zip.size)} gồm ${pkg.manifest.lessons.length} bài${content !== "json" ? ` và ${files.filter((f) => f.path.startsWith("audio/")).length} file audio` : ""}.${pkg.warnings.length ? ` Cảnh báo: ${pkg.warnings.join(" ")}` : ""} Làm tiếp theo mục "Hướng dẫn xuất bản".`,
      });
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error ? `Không tạo được ZIP: ${e.message}. Hãy thử xuất riêng JSON và audio.` : "Không tạo được ZIP." });
    } finally {
      setBusy(null);
    }
  };

  const select = "rounded-lg border bg-background px-2 py-1.5 text-sm";
  const toggle = (id: string) => setSelected((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));

  return (
    <div className="space-y-5">
      {message && (
        <p
          className={`rounded-xl border p-3 text-sm ${message.tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200" : message.tone === "warn" ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200" : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"}`}
        >
          {message.text}
        </p>
      )}

      <section className="rounded-2xl border bg-card p-4 shadow-xs">
        <h3 className="flex items-center gap-2 font-semibold">
          <FileArchive className="h-4 w-4 text-violet-500" /> Gói xuất bản (ZIP)
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Chứa <code>lessons/*.json</code>, <code>audio/&lt;ngôn ngữ&gt;/*.mp3</code>, <code>manifest.json</code> và <code>README.txt</code> — giải nén vào <code>public/listen-fill-data/</code> rồi deploy. Gói là TOÀN BỘ thư viện (bài đã xuất bản + bản nháp của bạn).
        </p>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-violet-600" checked={onlyPublished} onChange={(e) => setOnlyPublished(e.target.checked)} />
            Chỉ bài trạng thái “Xuất bản” (bỏ bài đang Nháp)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-violet-600" checked={excludeDemo} onChange={(e) => setExcludeDemo(e.target.checked)} />
            Bỏ bài mẫu (demo) khỏi website
          </label>
        </div>
        <p className="mt-2 text-sm">
          Sẽ xuất <b>{packageLessons.length}</b> bài · audio nháp kèm theo ≈ <b>{fmt(packageAudioBytes)}</b>
        </p>
        {packageAudioBytes > LARGE_ZIP && <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">Gói khá lớn — trình duyệt có thể chậm. Nên xuất riêng “Chỉ JSON” và “Chỉ audio”.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => exportZip("full")} disabled={!!busy || packageLessons.length === 0} className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">
            <Download className="h-4 w-4" /> {busy === "full" ? "Đang tạo…" : "Xuất gói đầy đủ"}
          </button>
          <button type="button" onClick={() => exportZip("json")} disabled={!!busy || packageLessons.length === 0} className="rounded-lg border px-3 py-2 text-sm hover:bg-accent disabled:opacity-40">
            {busy === "json" ? "Đang tạo…" : "Chỉ JSON + manifest"}
          </button>
          <button type="button" onClick={() => exportZip("audio")} disabled={!!busy || packageAudioBytes === 0} className="rounded-lg border px-3 py-2 text-sm hover:bg-accent disabled:opacity-40">
            {busy === "audio" ? "Đang tạo…" : "Chỉ audio"}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-4 shadow-xs">
        <h3 className="flex items-center gap-2 font-semibold">
          <FileJson className="h-4 w-4 text-violet-500" /> Xuất JSON (sao lưu / chia sẻ)
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <select value={filters.language} onChange={(e) => setFilters((f) => ({ ...f, language: e.target.value }))} className={select} aria-label="Ngôn ngữ">
            <option value="">Mọi ngôn ngữ</option>
            {[...new Set(library.map((l) => l.language))].map((l) => (
              <option key={l} value={l}>
                {LANGUAGES[l as LanguageCode]?.label ?? l}
              </option>
            ))}
          </select>
          <select value={filters.level} onChange={(e) => setFilters((f) => ({ ...f, level: e.target.value }))} className={select} aria-label="Cấp độ">
            <option value="">Mọi cấp độ</option>
            {LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          <select value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))} className={select} aria-label="Chủ đề">
            <option value="">Mọi chủ đề</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} className={select} aria-label="Trạng thái">
            <option value="">Mọi trạng thái</option>
            <option value="published">Xuất bản</option>
            <option value="draft">Nháp</option>
          </select>
          <button type="button" onClick={() => setSelected(new Set(filtered.map((l) => l.id)))} className="rounded-lg border px-2 py-1.5 text-sm hover:bg-accent">
            Chọn {filtered.length} bài đang lọc
          </button>
          <button type="button" onClick={() => setSelected(new Set())} className="rounded-lg px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent">
            Bỏ chọn
          </button>
        </div>
        <ul className="mt-3 max-h-72 divide-y overflow-y-auto rounded-xl border text-sm">
          {filtered.map((l) => (
            <li key={l.id} className="flex items-center gap-2 px-3 py-1.5">
              <input type="checkbox" className="accent-violet-600" checked={selected.has(l.id)} onChange={() => toggle(l.id)} aria-label={`Chọn ${l.title}`} />
              <span aria-hidden>{LANGUAGES[l.language]?.flag}</span>
              <span className="flex-1 truncate">{l.title}</span>
              <code className="text-xs text-muted-foreground">{l.id}</code>
              <button type="button" onClick={() => exportJson([l], `${l.id}.json`)} className="text-xs text-violet-600 hover:underline">
                JSON
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => exportJson(library.filter((l) => selected.has(l.id)), `listen-fill-${selected.size}-bai.json`)} disabled={selected.size === 0} className="rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">
            Xuất {selected.size} bài đã chọn
          </button>
          <button type="button" onClick={() => exportJson(library, "listen-fill-toan-bo-thu-vien.json")} className="rounded-lg border px-3 py-2 text-sm hover:bg-accent">
            Xuất toàn bộ thư viện ({library.length})
          </button>
        </div>
      </section>
    </div>
  );
}
