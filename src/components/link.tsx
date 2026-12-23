import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Link dùng cho cả hub: mặc định KHÔNG tải trước. Trang "Tất cả công cụ" có hàng chục liên kết, để Next tự tải trước
 * thì mỗi lần mở trang tốn gần trăm lượt gọi hàm trên Vercel. Chỗ nào thật sự cần thì truyền prefetch.
 */
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink {...props} prefetch={prefetch} />;
}
