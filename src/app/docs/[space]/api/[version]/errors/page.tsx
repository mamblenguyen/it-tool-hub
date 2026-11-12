import type { Metadata } from "next";
import { viewerSpace } from "@/modules/docs/auth/access";
import { getErrorCatalog } from "@/modules/docs/services/api-reference";
import { Badge } from "@/components/ui/form";
import { Breadcrumbs } from "@/modules/docs/components/docs/breadcrumbs";

export const metadata: Metadata = { title: "Error catalog" };

export default async function ErrorsPage({ params }: { params: Promise<{ space: string; version: string }> }) {
  const { space: spaceSlug, version } = await params;
  const { space } = await viewerSpace(spaceSlug);
  const errors = await getErrorCatalog(space.id);

  return (
    <div className="max-w-4xl">
      <Breadcrumbs items={[{ label: space.title, href: `/docs/${space.slug}` }, { label: `API ${version}`, href: `/docs/${space.slug}/api/${version}` }, { label: "Error catalog", href: "" }]} />
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Error catalog</h1>
      <p className="mt-2 text-muted-foreground">Các mã lỗi API có thể trả về và cách xử lý.</p>
      <div className="doc-prose mt-6 max-w-none">
        <div className="table-wrap">
          <table>
            <thead><tr><th>HTTP</th><th>Code</th><th>Mô tả</th><th>Cách xử lý</th></tr></thead>
            <tbody>
              {errors.map((e) => (
                <tr key={e.id}>
                  <td><Badge tone={e.httpStatus < 500 ? "amber" : "red"}>{e.httpStatus}</Badge></td>
                  <td><code>{e.code}</code></td>
                  <td><strong>{e.title}</strong>{e.description && <><br />{e.description}</>}</td>
                  <td>{e.resolution}</td>
                </tr>
              ))}
              {errors.length === 0 && <tr><td colSpan={4}>Chưa có dữ liệu.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
