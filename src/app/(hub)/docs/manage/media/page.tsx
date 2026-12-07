import { db } from "@/core/db";
import { requireStaff } from "@/modules/docs/admin";
import { MediaUploader } from "@/modules/docs/components/admin/media-uploader";
import { formatDate } from "@/core/utils";

export const metadata = { title: "Hình ảnh" };

export default async function MediaPage() {
  const user = await requireStaff("content:write");
  const items = await db.media.findMany({ where: { workspaceId: user.workspaceId }, orderBy: { createdAt: "desc" },take: 60, select: { id: true, filename: true, size: true, createdAt: true } });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Hình ảnh</h1>
      <MediaUploader />
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {items.map((m) => (
          <li key={m.id} className="overflow-hidden rounded-lg border bg-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/media/${m.id}`} alt={m.filename} className="aspect-video w-full object-cover" loading="lazy" />
            <div className="p-2 text-xs">
              <p className="truncate font-medium">{m.filename}</p>
              <p className="text-muted-foreground">{Math.round(m.size / 1024)} KB · {formatDate(m.createdAt)}</p>
              <code className="block select-all truncate">{`![](/api/media/${m.id})`}</code>
            </div>
          </li>
        ))}
        {items.length === 0 && <li className="col-span-full text-muted-foreground">Chưa có ảnh.</li>}
      </ul>
    </div>
  );
}
