import { savePost } from "@/modules/blog/actions";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Label, Textarea } from "@/components/ui/form";

type Post = { id: string; title: string; description: string; keyword: string; content: string; status: string };

export function PostForm({ post }: { post?: Post }) {
  return (
    <ActionForm action={savePost.bind(null, post?.id ?? null)} resetOnSuccess={!post} submitLabel="Lưu bài" className="space-y-3">
      <div><Label htmlFor="title">Tiêu đề (30–65 ký tự)</Label><Input id="title" name="title" defaultValue={post?.title} required /></div>
      <div><Label htmlFor="description">Mô tả SEO (110–165 ký tự)</Label><Textarea id="description" name="description" rows={2} defaultValue={post?.description} /></div>
      <div><Label htmlFor="keyword">Từ khóa chính</Label><Input id="keyword" name="keyword" defaultValue={post?.keyword} /></div>
      <div><Label htmlFor="content">Nội dung (Markdown)</Label><Textarea id="content" name="content" rows={post ? 22 : 8} defaultValue={post?.content} required className="font-mono text-xs" /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publish" defaultChecked={post?.status === "PUBLISHED"} /> Đăng công khai tại /tin-tuc</label>
    </ActionForm>
  );
}
