import { ListenFillHome } from "@/modules/listen-fill/components/ListenFillHome";

export default async function ListenFillPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  return (
    <>
      {denied === "studio" && (
        <p role="alert" className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
          Mục Quản lý nội dung chỉ dành cho người có vai trò <b>Biên tập nội dung</b>. Liên hệ Super Admin nếu bạn cần quyền này.
        </p>
      )}
      <ListenFillHome />
    </>
  );
}
