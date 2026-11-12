"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookA, Download, Pencil, Search, Trash2, Upload, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";
import { cn } from "@/core/utils";
import { downloadBlob } from "../audio";
import { BUILTIN_COUNT, builtinEntries, type CustomEntry } from "../lexicon";
import { useLexicon } from "../lexicon-store";

type Props = {
  onClose: () => void;
  /** Điền sẵn từ cần thêm (vd. bấm vào một từ lạ ở phần xem trước) */
  initialWord?: string;
  /** Nghe thử cách đọc bằng giọng đang chọn */
  onPreview?: (say: string) => void;
};

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();

export function LexiconDialog({ onClose, initialWord, onPreview }: Props) {
  const { custom, save, remove, exportJson, importJson } = useLexicon();
  const [tab, setTab] = useState<"mine" | "builtin">("mine");
  const [q, setQ] = useState("");
  const [form, setForm] = useState<CustomEntry>({ word: initialWord ?? "", say: "", heard: "" });
  const [editing, setEditing] = useState<string | undefined>();
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sayRef = useRef<HTMLInputElement>(null);

  // the parent passes a new onClose on every render: read it through a ref so the listener is set up once
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    if (initialWord) sayRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // focus only when the dialog opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const builtin = useMemo(() => builtinEntries(), []);
  const words = norm(q).split(/\s+/).filter(Boolean);
  const match = (...fields: (string | undefined)[]) => words.every((w) => norm(fields.join(" ")).includes(w));
  const mine = custom.filter((e) => match(e.word, e.say, e.heard));
  const shown = builtin.filter((e) => match(...e.words, e.say, ...e.heard));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.word.trim() || !form.say.trim()) return;
    try {
      save({ word: form.word.trim(), say: form.say.trim(), heard: form.heard?.trim() || undefined }, editing);
      setMessage({ tone: "ok", text: `Đã lưu “${form.word.trim()}”.` });
      setForm({ word: "", say: "", heard: "" });
      setEditing(undefined);
      setTab("mine");
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto p-4 sm:pt-[6vh]" role="dialog" aria-modal="true" aria-labelledby="lexicon-title">
      <button type="button" aria-label="Đóng" className="fixed inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-popover shadow-2xl">
        <header className="flex items-start gap-3 border-b p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"><BookA className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 id="lexicon-title" className="text-lg font-semibold">Từ điển phát âm</h2>
            <p className="text-sm text-muted-foreground">
              Dạy giọng đọc cách đọc từ tiếng Anh, tên riêng. Cột “Nhận dạng hay ra” giúp tự sửa kết quả khi chuyển giọng nói thành văn bản.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted"><X className="size-4" /></button>
        </header>

        <form onSubmit={submit} className="grid gap-3 border-b bg-muted/30 p-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="lx-word">Từ / cụm từ</Label>
            <Input id="lx-word" value={form.word} onChange={(e) => setForm({ ...form, word: e.target.value })} placeholder="vd: Salesforce" required maxLength={80} />
          </div>
          <div>
            <Label htmlFor="lx-say">Cách đọc (viết kiểu Việt)</Label>
            <div className="flex gap-1.5">
              <Input id="lx-say" ref={sayRef} value={form.say} onChange={(e) => setForm({ ...form, say: e.target.value })} placeholder="vd: seo phót" required maxLength={200} />
              {onPreview && (
                <Button type="button" variant="outline" size="icon" title="Nghe thử" aria-label="Nghe thử" disabled={!form.say.trim()} onClick={() => onPreview(form.say.trim())}>
                  <Volume2 className="size-4" />
                </Button>
              )}
            </div>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="lx-heard">Nhận dạng hay ra <span className="font-normal text-muted-foreground">(không bắt buộc, ngăn bằng dấu phẩy)</span></Label>
            <Input id="lx-heard" value={form.heard ?? ""} onChange={(e) => setForm({ ...form, heard: e.target.value })} placeholder="vd: seo phốt, xeo phót" maxLength={300} />
            <p className="mt-1 text-xs text-muted-foreground">Khi nhận dạng giọng nói, các cụm này và “cách đọc” sẽ được sửa thành “{form.word.trim() || "từ gốc"}”.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <Button type="submit" disabled={!form.word.trim() || !form.say.trim()}>{editing ? "Lưu thay đổi" : "Thêm vào từ điển"}</Button>
            {editing && (
              <Button type="button" variant="ghost" onClick={() => { setEditing(undefined); setForm({ word: "", say: "", heard: "" }); }}>Hủy sửa</Button>
            )}
            {message && <span className={cn("text-sm", message.tone === "ok" ? "text-emerald-600 dark:text-emerald-400" : "text-destructive")}>{message.text}</span>}
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
          <div className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
            {(["mine", "builtin"] as const).map((t) => (
              <button key={t} type="button" onClick={() => setTab(t)} className={cn("rounded-md px-3 py-1", tab === t ? "bg-background font-medium shadow-xs" : "text-muted-foreground")}>
                {t === "mine" ? `Của tôi (${custom.length})` : `Có sẵn (${BUILTIN_COUNT})`}
              </button>
            ))}
          </div>
          <label className="ml-auto flex h-8 items-center gap-2 rounded-md border bg-background px-2.5 text-sm">
            <Search className="size-3.5 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm từ..." aria-label="Tìm trong từ điển" className="w-32 bg-transparent outline-none placeholder:text-muted-foreground" />
          </label>
        </div>

        <div className="min-h-[160px] flex-1 overflow-y-auto px-5 py-3">
          {tab === "mine" ? (
            mine.length ? (
              <ul className="divide-y rounded-lg border text-sm">
                {mine.map((e) => (
                  <li key={e.word} className="flex items-center gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p><span className="font-medium">{e.word}</span> <span className="text-muted-foreground">→</span> {e.say}</p>
                      {e.heard && <p className="truncate text-xs text-muted-foreground">Nhận dạng hay ra: {e.heard}</p>}
                    </div>
                    {onPreview && <button type="button" title="Nghe thử" aria-label={`Nghe thử ${e.word}`} className="text-muted-foreground hover:text-foreground" onClick={() => onPreview(e.say)}><Volume2 className="size-4" /></button>}
                    <button type="button" title="Sửa" aria-label={`Sửa ${e.word}`} className="text-muted-foreground hover:text-foreground" onClick={() => { setEditing(e.word); setForm({ word: e.word, say: e.say, heard: e.heard ?? "" }); }}><Pencil className="size-4" /></button>
                    <button type="button" title="Xóa" aria-label={`Xóa ${e.word}`} className="text-muted-foreground hover:text-destructive" onClick={() => remove(e.word)}><Trash2 className="size-4" /></button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                {custom.length ? "Không có từ phù hợp." : "Chưa có từ nào. Thêm tên sản phẩm, tên khách hàng, thuật ngữ nội bộ... ở form phía trên."}
              </p>
            )
          ) : (
            <ul className="grid gap-x-4 text-sm sm:grid-cols-2">
              {shown.map((e) => (
                <li key={e.words[0]} className="flex items-center gap-2 border-b py-1.5">
                  <span className="min-w-0 flex-1 truncate"><span className="font-medium">{e.words.join(", ")}</span> <span className="text-muted-foreground">→ {e.say}</span></span>
                  <button type="button" title="Chép sang “Của tôi” để sửa" className="text-muted-foreground hover:text-foreground" onClick={() => { setEditing(undefined); setForm({ word: e.words[0], say: e.say, heard: e.heard.filter((h) => h !== e.say).join(", ") }); }}>
                    <Pencil className="size-3.5" />
                  </button>
                </li>
              ))}
              {shown.length === 0 && <li className="py-4 text-muted-foreground">Không có từ phù hợp.</li>}
            </ul>
          )}
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t px-5 py-3 text-sm">
          <span className="mr-auto text-xs text-muted-foreground">Lưu trên trình duyệt này. Xuất file để dùng ở máy khác hoặc gửi đồng nghiệp.</span>
          <Button size="sm" variant="outline" disabled={!custom.length} onClick={() => downloadBlob(new Blob([exportJson()], { type: "application/json" }), "tu-dien-phat-am.json")}>
            <Download className="size-3.5" /> Xuất file
          </Button>
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}><Upload className="size-3.5" /> Nhập file</Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                const n = importJson(await f.text());
                setMessage({ tone: "ok", text: `Đã nhập ${n} từ.` });
                setTab("mine");
              } catch {
                setMessage({ tone: "error", text: "File không đúng định dạng từ điển (JSON)." });
              }
            }}
          />
        </footer>
      </div>
    </div>
  );
}
