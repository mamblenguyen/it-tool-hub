"use client";
// TOOL 06 — Prompt Builder: ghép prompt từ mẫu + quy tắc (không dùng mô hình ngôn ngữ / API nào), lưu prompt yêu thích.
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Copy, Sparkles, Star, Trash2, Wand } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { approxTokens, BUILDER, BUILDER_FIELDS, buildPrompt, NEGATIVE_GROUPS, PROMPT_TOKEN_LIMIT, STYLE_PRESETS, type BuilderField } from "../lib/prompts";
import { MAX_SAVED_PROMPTS, parsePrompts, promptStore, writePrompts, type SavedPrompt } from "../lib/prompt-store";
import { Field, Notice, Panel, StudioPage, toast } from "./ui";

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Đã sao chép.");
  } catch {
    toast("Trình duyệt chặn sao chép — hãy bôi đen và Ctrl+C.", "error");
  }
}

export function PromptBuilder({ userId, saved }: { userId: string; saved: string | null }) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [fields, setFields] = useState<Partial<Record<BuilderField, string>>>({});
  const [negatives, setNegatives] = useState<string[]>(["quality", "text", "anatomy"]);
  const [extraNegative, setExtraNegative] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [filter, setFilter] = useState("");

  useEffect(() => promptStore.init(userId, saved), [userId, saved]);
  const raw = useSyncExternalStore(promptStore.subscribe, promptStore.read, () => "");
  const items = useMemo(() => parsePrompts(raw), [raw]);

  const built = buildPrompt({ subject, details, ...fields, negatives, extraNegative });
  const tokens = approxTokens(built.prompt);
  const shown = items.filter((p) => !filter || `${p.title} ${p.prompt} ${p.category}`.toLowerCase().includes(filter.toLowerCase()));

  function save() {
    if (!built.prompt) return toast("Prompt đang trống.", "error");
    if (items.length >= MAX_SAVED_PROMPTS) return toast(`Đã đủ ${MAX_SAVED_PROMPTS} prompt — xoá bớt để lưu thêm.`, "error");
    const item: SavedPrompt = { id: crypto.randomUUID(), title: title.trim() || subject.trim().slice(0, 60) || "Prompt", prompt: built.prompt, negative: built.negative, category: category.trim(), createdAt: new Date().toISOString() };
    writePrompts([item, ...items]);
    setTitle("");
    toast("Đã lưu vào prompt yêu thích (theo tài khoản).");
  }

  // FLUX không dùng negative prompt → chỉ gửi prompt chính sang trang Tạo ảnh
  const use = (p: { prompt: string }) => router.push(`/ai-image-studio/generate?${new URLSearchParams({ prompt: p.prompt })}`);

  return (
    <StudioPage title="Prompt Builder" description="Ghép prompt tiếng Anh từ các lựa chọn tiếng Việt: chủ thể, phong cách, ánh sáng, góc chụp, bối cảnh, màu sắc, bố cục. Công cụ dựa trên mẫu có sẵn, không dùng AI." icon={<Wand />}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        <Panel title="Thành phần">
          <div className="space-y-4">
            <Field label="Chủ thể (tiếng Anh)" htmlFor="pb-subject" hint="Ví dụ: a red vintage car · an old fisherman · a cup of coffee">
              <Input id="pb-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
            </Field>
            <Field label="Chi tiết thêm" htmlFor="pb-details" hint="Hành động, trang phục, chất liệu… cách nhau bằng dấu phẩy.">
              <Input id="pb-details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={300} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              {BUILDER_FIELDS.map((f) => (
                <Field key={f.key} label={f.label} htmlFor={`pb-${f.key}`}>
                  <Select id={`pb-${f.key}`} value={fields[f.key] ?? ""} onChange={(e) => setFields((prev) => ({ ...prev, [f.key]: e.target.value }))}>
                    {BUILDER[f.key].map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Negative prompt — tránh (để sao chép; FLUX trong Studio không dùng phần này)</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {NEGATIVE_GROUPS.map((g) => (
                  <label key={g.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="size-4 accent-fuchsia-600" checked={negatives.includes(g.id)} onChange={(e) => setNegatives((prev) => (e.target.checked ? [...prev, g.id] : prev.filter((x) => x !== g.id)))} />
                    {g.label}
                  </label>
                ))}
              </div>
              <Input aria-label="Negative prompt thêm" placeholder="Thêm (tiếng Anh), vd: hat, glasses" value={extraNegative} onChange={(e) => setExtraNegative(e.target.value)} maxLength={300} />
            </fieldset>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">Mẫu nhanh theo preset của trình tạo ảnh</summary>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {STYLE_PRESETS.filter((p) => p.positive).map((p) => (
                  <Button key={p.id} size="sm" variant="outline" onClick={() => setDetails((d) => [d, p.positive].filter(Boolean).join(", "))}>
                    {p.label}
                  </Button>
                ))}
              </div>
            </details>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Kết quả" aside={<span className={tokens > PROMPT_TOKEN_LIMIT ? "text-xs text-amber-600" : "text-xs text-muted-foreground"}>~{tokens}/75 token</span>}>
            <div className="space-y-3">
              <Textarea readOnly rows={5} value={built.prompt} aria-label="Prompt" placeholder="Chọn các thành phần bên trái…" />
              <Textarea readOnly rows={2} value={built.negative} aria-label="Negative prompt" />
              {tokens > PROMPT_TOKEN_LIMIT && <Notice tone="warn">Prompt dài hơn khoảng 75 token: phần cuối có thể bị mô hình bỏ qua.</Notice>}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => use(built)} disabled={!built.prompt}>
                  <Sparkles /> Dùng để tạo ảnh
                </Button>
                <Button variant="outline" onClick={() => void copy(built.prompt)} disabled={!built.prompt}>
                  <Copy /> Sao chép prompt
                </Button>
                <Button variant="outline" onClick={() => void copy(built.negative)} disabled={!built.negative}>
                  <Copy /> Sao chép negative
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t pt-3">
                <Input aria-label="Tên prompt" placeholder="Tên (tuỳ chọn)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
                <Input aria-label="Nhóm" placeholder="Nhóm, vd: Sản phẩm" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={40} />
                <Button variant="secondary" className="col-span-2" onClick={save} disabled={!built.prompt}>
                  <Star /> Lưu vào yêu thích
                </Button>
              </div>
            </div>
          </Panel>

          <Panel title={`Prompt yêu thích (${items.length})`}>
            <Input aria-label="Tìm prompt" placeholder="Tìm…" value={filter} onChange={(e) => setFilter(e.target.value)} className="mb-3" />
            {shown.length === 0 ? (
              <p className="text-sm text-muted-foreground">{items.length ? "Không có prompt khớp." : "Chưa có prompt nào. Bấm “Lưu vào yêu thích” để lưu theo tài khoản của bạn."}</p>
            ) : (
              <ul className="max-h-[480px] space-y-2 overflow-auto">
                {shown.map((p) => (
                  <li key={p.id} className="rounded-lg border p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{p.title}</p>
                        {p.category && <p className="text-xs text-fuchsia-600 dark:text-fuchsia-300">{p.category}</p>}
                      </div>
                      <div className="flex shrink-0">
                        <Button size="icon" variant="ghost" className="size-7" aria-label="Dùng để tạo ảnh" title="Dùng để tạo ảnh" onClick={() => use(p)}>
                          <Sparkles />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-7" aria-label="Sao chép" title="Sao chép" onClick={() => void copy(p.prompt)}>
                          <Copy />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-7 text-destructive" aria-label="Xoá" title="Xoá" onClick={() => writePrompts(items.filter((x) => x.id !== p.id))}>
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{p.prompt}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </StudioPage>
  );
}
