"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2 } from "lucide-react";
import { previewMarkdown, removeDocument, restoreDocumentVersion, saveDocument } from "@/modules/docs/actions/documents";
import { ReviewPanel, type PanelAction, type PanelEvent } from "@/modules/docs/components/admin/review-panel";
import { ConfirmButton } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Badge, FieldError, Input, Label, Select, Textarea } from "@/components/ui/form";
import { slugify } from "@/core/slug";
import { formatDate } from "@/core/utils";

type Cat = { id: string; title: string; spaceId: string };
type Space = { id: string; title: string; slug: string };
type Version = { id: string; version: number; title: string; note: string | null; createdAt: string; by: string | null };
type Doc = {
  id: string; spaceId: string; categoryId: string | null; title: string; slug: string; summary: string; content: string; status: string;
  tags: string[]; seoTitle: string; seoDescription: string; canonicalUrl: string; ogImage: string; position: number; currentVersion: number;
};

export type ReviewInfo = { statusLabel: string; actions: PanelAction[]; events: PanelEvent[] };

export function DocumentEditor({ doc, spaces, categories, versions, canWrite, canDelete, review }: {
  doc: Doc | null; spaces: Space[]; categories: Cat[]; versions: Version[]; canWrite: boolean; canDelete: boolean; review: ReviewInfo | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [f, setF] = useState({
    spaceId: doc?.spaceId ?? spaces[0]?.id ?? "", categoryId: doc?.categoryId ?? "", title: doc?.title ?? "", slug: doc?.slug ?? "", summary: doc?.summary ?? "",
    content: doc?.content ?? "", tags: (doc?.tags ?? []).join(", "), seoTitle: doc?.seoTitle ?? "", seoDescription: doc?.seoDescription ?? "",
    canonicalUrl: doc?.canonicalUrl ?? "", ogImage: doc?.ogImage ?? "", position: doc?.position ?? 0, note: "",
  });
  const [baseline] = useState(() => JSON.stringify({ t: f.title, s: f.summary, c: f.content, g: f.tags, p: f.position, k: f.categoryId, st: f.seoTitle, sd: f.seoDescription, cu: f.canonicalUrl, og: f.ogImage, sl: f.slug }));
  const snapshot = JSON.stringify({ t: f.title, s: f.summary, c: f.content, g: f.tags, p: f.position, k: f.categoryId, st: f.seoTitle, sd: f.seoDescription, cu: f.canonicalUrl, og: f.ogImage, sl: f.slug });
  const dirty = snapshot !== baseline;
  const contentChanged = !!doc && (f.title !== doc.title || f.summary !== doc.summary || f.content !== doc.content);
  const [slugTouched, setSlugTouched] = useState(!!doc);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const taRef = useRef<HTMLTextAreaElement>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  // Debounced server-side preview (same sanitising pipeline as the public site).
  useEffect(() => {
    const t = setTimeout(async () => {
      const r = await previewMarkdown(f.content);
      if (r) setPreview(r.html);
    }, 400);
    return () => clearTimeout(t);
  }, [f.content]);

  function payload() {
    return {
      ...f,
      categoryId: f.categoryId || null,
      tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
    };
  }

  function save() {
    if (doc && contentChanged && ["IN_REVIEW", "APPROVED", "PUBLISHED"].includes(doc.status) && !window.confirm("Thay đổi nội dung sẽ đưa tài liệu về Nháp và cần duyệt lại. Tiếp tục lưu?")) return;
    start(async () => {
      setErrors({});
      setMessage(null);
      const res = await saveDocument(doc?.id ?? null, payload());
      if (!res.ok) {
        setErrors(res.error.fields ?? {});
        return setMessage({ kind: "err", text: res.error.message });
      }
      setMessage({ kind: "ok", text: `Đã lưu (phiên bản ${res.data.version})` });
      if (!doc) router.replace(`/docs/manage/documents/${res.data.id}`);
      else router.refresh();
    });
  }

  async function uploadImage(file: File) {
    const fd = new FormData();
    fd.set("file", file);
    const res = await fetch("/api/admin/media", { method: "POST", body: fd });
    const json = await res.json();
    if (!res.ok) return setMessage({ kind: "err", text: json.error ?? "Tải ảnh thất bại" });
    const ta = taRef.current;
    const md = `![${file.name.replace(/\.[^.]+$/, "")}](${json.url})`;
    const pos = ta?.selectionStart ?? f.content.length;
    set("content", f.content.slice(0, pos) + md + f.content.slice(pos));
  }

  const cats = categories.filter((c) => c.spaceId === f.spaceId);
  const space = spaces.find((s) => s.id === f.spaceId);
  const ro = !canWrite;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{doc ? "Chỉnh sửa tài liệu" : "Tạo tài liệu"}</h1>
        {dirty && <Badge tone="amber">Chưa lưu</Badge>}
        <div className="ml-auto flex flex-wrap gap-2">
          {doc && space && <Button asChild variant="outline" size="sm"><a href={`/docs/${space.slug}/${doc.slug}`} target="_blank" rel="noreferrer">Xem như người đọc</a></Button>}
          {canWrite && <Button onClick={save} disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />} Lưu</Button>}
          {doc && canDelete && <ConfirmButton variant="destructive" label="Xóa" confirm="Xóa vĩnh viễn tài liệu và lịch sử?" action={() => removeDocument(doc.id)} redirectTo="/docs/manage/documents" />}
        </div>
      </div>
      {!canWrite && <p className="rounded-md border bg-muted p-3 text-sm">Bạn đang ở vai trò người duyệt: chỉ xem nội dung và dùng khung Review để nhận xét, duyệt hoặc yêu cầu sửa.</p>}
      {message && <p role={message.kind === "err" ? "alert" : "status"} className={`rounded-md border p-3 text-sm ${message.kind === "err" ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-emerald-500/40 bg-emerald-500/10"}`}>{message.text}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-4">
          <div>
            <Label htmlFor="title">Tiêu đề</Label>
            <Input id="title" value={f.title} disabled={ro} maxLength={200} onChange={(e) => { set("title", e.target.value); if (!slugTouched) set("slug", slugify(e.target.value)); }} />
            <FieldError message={errors.title} />
          </div>
          <div>
            <Label htmlFor="summary">Tóm tắt</Label>
            <Input id="summary" value={f.summary} disabled={ro} maxLength={500} onChange={(e) => set("summary", e.target.value)} />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <div role="tablist" className="inline-flex rounded-md border p-0.5 text-sm">
                {(["edit", "preview"] as const).map((t) => (
                  <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`cursor-pointer rounded px-3 py-1 ${tab === t ? "bg-accent font-medium" : "text-muted-foreground"}`}>{t === "edit" ? "Soạn thảo" : "Xem trước"}</button>
                ))}
              </div>
              {canWrite && (
                <label className="inline-flex cursor-pointer items-center gap-1 text-sm text-primary">
                  <ImagePlus className="size-4" /> Chèn ảnh
                  <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadImage(file); e.target.value = ""; }} />
                </label>
              )}
            </div>
            {tab === "edit" ? (
              <Textarea ref={taRef} value={f.content} disabled={ro} onChange={(e) => set("content", e.target.value)} rows={26} className="font-mono text-[13px] leading-6" aria-label="Nội dung Markdown" />
            ) : (
              <div className="doc-prose min-h-[30rem] rounded-md border bg-card p-6" dangerouslySetInnerHTML={{ __html: preview }} />
            )}
            <FieldError message={errors.content} />
            <p className="mt-1 text-xs text-muted-foreground">Hỗ trợ GFM, bảng, code (Shiki), callout <code>&gt; [!NOTE]</code>. HTML thô bị loại bỏ; MDX không được thực thi.</p>
          </div>
        </div>

        <aside className="space-y-4">
          {doc && review && (
            <ReviewPanel documentId={doc.id} status={doc.status} statusLabel={review.statusLabel} version={doc.currentVersion} actions={review.actions} events={review.events} blockedReason={dirty && canWrite ? "Có thay đổi chưa lưu. Hãy lưu trước khi chuyển bước để reviewer thấy đúng nội dung." : null} />
          )}
          <div>
            <Label htmlFor="space">Space</Label>
            <Select id="space" value={f.spaceId} disabled={ro || !!doc} onChange={(e) => { set("spaceId", e.target.value); set("categoryId", ""); }}>
              {spaces.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="category">Danh mục</Label>
            <Select id="category" value={f.categoryId} disabled={ro} onChange={(e) => set("categoryId", e.target.value)}>
              <option value="">— Gốc —</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </Select>
            <FieldError message={errors.categoryId} />
          </div>
          <div>
            <Label htmlFor="slug">Slug</Label>
            <Input id="slug" value={f.slug} disabled={ro} onChange={(e) => { setSlugTouched(true); set("slug", e.target.value); }} />
            <FieldError message={errors.slug} />
          </div>
          <div>
            <Label htmlFor="position">Thứ tự</Label>
            <Input id="position" type="number" min={0} value={f.position} disabled={ro} onChange={(e) => set("position", Number(e.target.value) || 0)} />
          </div>
          <div>
            <Label htmlFor="tags">Tags (cách nhau bởi dấu phẩy)</Label>
            <Input id="tags" value={f.tags} disabled={ro} onChange={(e) => set("tags", e.target.value)} />
          </div>
          <fieldset className="space-y-3 rounded-lg border p-3">
            <legend className="px-1 text-xs font-semibold uppercase text-muted-foreground">SEO</legend>
            <div><Label htmlFor="seoTitle">Meta title</Label><Input id="seoTitle" value={f.seoTitle} disabled={ro} onChange={(e) => set("seoTitle", e.target.value)} /></div>
            <div><Label htmlFor="seoDescription">Meta description</Label><Textarea id="seoDescription" rows={3} value={f.seoDescription} disabled={ro} onChange={(e) => set("seoDescription", e.target.value)} /></div>
            <div><Label htmlFor="canonical">Canonical URL</Label><Input id="canonical" value={f.canonicalUrl} disabled={ro} placeholder="https://…" onChange={(e) => set("canonicalUrl", e.target.value)} /><FieldError message={errors.canonicalUrl} /></div>
            <div><Label htmlFor="og">Ảnh OG</Label><Input id="og" value={f.ogImage} disabled={ro} onChange={(e) => set("ogImage", e.target.value)} /><FieldError message={errors.ogImage} /></div>
          </fieldset>
          {canWrite && <div><Label htmlFor="note">Ghi chú thay đổi</Label><Input id="note" value={f.note} maxLength={200} onChange={(e) => set("note", e.target.value)} placeholder="Ví dụ: sửa lỗi chính tả" /></div>}

          {doc && (
            <section className="rounded-lg border p-3">
              <h2 className="mb-2 text-sm font-semibold">Lịch sử chỉnh sửa</h2>
              <ul className="max-h-72 space-y-2 overflow-y-auto text-sm">
                {versions.map((v) => (
                  <li key={v.id} className="flex items-start justify-between gap-2 border-b pb-2 last:border-0">
                    <div className="min-w-0">
                      <p className="font-medium">v{v.version}{v.version === doc.currentVersion && <Badge tone="blue" className="ml-1">hiện tại</Badge>}</p>
                      <p className="truncate text-xs text-muted-foreground">{v.note ?? v.title}</p>
                      <p className="text-xs text-muted-foreground">{v.by ?? "—"} · {formatDate(v.createdAt)}</p>
                    </div>
                    {canWrite && v.version !== doc.currentVersion && <ConfirmButton size="sm" label="Khôi phục" confirm={`Khôi phục nội dung từ phiên bản ${v.version}? Một phiên bản mới sẽ được tạo.`} action={() => restoreDocumentVersion(doc.id, v.version)} />}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
