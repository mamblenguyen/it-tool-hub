import Link from "@/components/link";
import { Download } from "lucide-react";
import { requireStaff } from "@/modules/docs/admin";
import { highlightCode, renderMarkdown } from "@/modules/docs/lib/markdown";
import { IMPORT_SAMPLES, UPDATE_SAMPLES, VERSION_SAMPLES, readGuide, readSample, type ImportSample } from "@/modules/docs/lib/import-samples";
import { CodeTabs, type CodeTab } from "@/modules/docs/components/docs/code-tabs";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/core/utils";

export const metadata = { title: "Hướng dẫn import API" };

export default async function ImportGuidePage() {
  await requireStaff();
  const load = (list: readonly ImportSample[]) => Promise.all(list.map(async (s) => ({ s, raw: await readSample(s) })));
  const [samples, updateSamples, versionSamples, guide] = await Promise.all([load(IMPORT_SAMPLES), load(UPDATE_SAMPLES), load(VERSION_SAMPLES), readGuide().then(renderMarkdown)]);
  const toTabs = (list: { s: ImportSample; raw: string }[]): Promise<CodeTab[]> => Promise.all(list.map(async ({ s, raw }) => ({ id: s.id, label: s.label, raw, html: await highlightCode(raw, s.lang) })));
  const [tabs, updateTabs, versionTabs] = await Promise.all([toTabs(samples), toTabs(updateSamples), toTabs(versionSamples)]);
  const card = (s: ImportSample) => (
    <li key={s.id} className="flex flex-col rounded-xl border bg-card shadow-xs p-4">
      <p className="font-medium">{s.label}</p>
      <p className="mt-1 flex-1 text-xs text-muted-foreground">{s.note}</p>
      <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">{s.file}</p>
      <a href={`/api/admin/templates/${s.file}`} download className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-3")}>
        <Download className="size-3.5" /> Tải về
      </a>
    </li>
  );

  return (
    <div className="space-y-10">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">Hướng dẫn import API</h1>
        <p className="max-w-3xl text-muted-foreground">
          Viết một file mô tả API (OpenAPI hoặc Swagger), import vào dự án và tài liệu API Reference sẽ tự hiển thị. Sao chép file mẫu bên dưới, sửa theo module của bạn, rồi import tại{" "}
          <Link href="/docs/manage/api" className="text-primary hover:underline">Admin → API Reference</Link>.
        </p>
      </header>

      <section id="file-mau" className="space-y-4">
        <h2 className="text-xl font-semibold">File mẫu</h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {samples.map(({ s }) => card(s))}
        </ul>
        <p className="text-sm text-muted-foreground">Xem trực tiếp nội dung từng file (có nút sao chép):</p>
        <CodeTabs tabs={tabs} />
      </section>

      <section id="mau-cap-nhat" className="space-y-4">
        <h2 className="text-xl font-semibold">Cập nhật một module: v1 → v2</h2>
        <ol className="max-w-3xl list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Import bản đầu (file v1, <code>info.version: 1.0.0</code>) vào phiên bản API trống: không gắn nhãn &quot;Mới&quot;.</li>
          <li>
            Khi API đổi, viết file cập nhật chỉ chứa endpoint <strong>mới hoặc đổi</strong>, <code>info.version</code> <strong>lớn hơn</strong> (2.0.0) và <strong>cùng tag</strong> module,
            rồi import bằng cách &quot;Thêm mới và cập nhật&quot;.
          </li>
          <li>
            Trên docs, dropdown đầu sidebar có &quot;Latest · v2.0.0&quot; và &quot;Version 1 · v1.0.0&quot; (giống trang Next.js): chọn version nào thì toàn bộ docs hiện như ở version đó.
            Ở Latest, endpoint đổi có nhãn Cập nhật, endpoint mới có nhãn Mới trong cùng module; Changelog có mục v2.0.0.
          </li>
        </ol>
        <ul className="grid gap-3 sm:grid-cols-2">{updateSamples.map(({ s }) => card(s))}</ul>
        <CodeTabs tabs={updateTabs} />
      </section>

      <section id="mau-phien-ban" className="space-y-4">
        <h2 className="text-xl font-semibold">Bộ mẫu phiên bản (import lần lượt 1 → 5)</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Hệ thống tự nhận <strong>module</strong> theo <code>tag</code> và <strong>phiên bản</strong> theo <code>x-version</code> / <code>info.version</code>. Import lần lượt 5 file này
          (cách import mặc định) để thấy đủ các trường hợp: mới, cập nhật, breaking, không đổi, deprecated, đã gỡ, tự tăng version, nhiều module trong một file.
          Đầu mỗi file ghi rõ kết quả mong đợi. Các file dùng path <code>/demo/…</code> nên không ảnh hưởng API thật; thử xong hãy xóa 2 nhóm “Mẫu phiên bản”.
        </p>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{versionSamples.map(({ s }) => card(s))}</ul>
        <CodeTabs tabs={versionTabs} />
      </section>

      <section id="huong-dan" className="space-y-2">
        <h2 className="text-xl font-semibold">Hướng dẫn chi tiết</h2>
        {/* Rendered from samples/HUONG-DAN-VIET-FILE-API.md through the same sanitising pipeline as the docs. */}
        <div className="doc-prose" dangerouslySetInnerHTML={{ __html: guide.html }} />
      </section>
    </div>
  );
}
