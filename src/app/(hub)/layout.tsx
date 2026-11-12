import { getCurrentUser } from "@/core/auth/session";
import { can, type Permission, type Role } from "@/modules/docs/auth/permissions";
import { AppShell } from "@/components/shell/app-shell";
import { TOOL_NAV } from "@/components/shell/nav";

/**
 * Khung chung (sidebar trái + thanh trên) cho mọi trang nội bộ: trang chủ, các tool, quản trị, tài khoản.
 * Nằm ở layout của route group nên sidebar giữ nguyên khi chuyển giữa các tool.
 * Việc kiểm tra đăng nhập / quyền vẫn do từng trang (hoặc layout con) làm; chưa đăng nhập thì chỉ render trang con
 * để trang con tự chuyển hướng về /login với đúng tham số `next`.
 */
export default async function HubLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) return children;

  const docsRole = user.tools.docs as Role | undefined;
  const docsLinks = docsRole ? TOOL_NAV.docs.filter((l) => !l.perm || can(docsRole, l.perm as Permission)).map((l) => l.href) : [];

  return (
    <AppShell user={user} docsLinks={docsLinks}>
      {children}
    </AppShell>
  );
}
