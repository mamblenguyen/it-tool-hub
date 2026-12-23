import type { Metadata } from "next";
import Link from "@/components/link";

export const metadata: Metadata = { title: "Điều khoản sử dụng" };

// Bản nháp mô tả đúng cách phần mềm đang hoạt động. Chủ trang cần rà soát (thông tin người vận hành...).
export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-10">
      <Link href="/" className="text-sm text-primary">← Trang chủ</Link>
      <h1 className="text-3xl font-bold">Điều khoản sử dụng</h1>
      <h2 className="text-lg font-semibold">1. Tài khoản</h2>
      <p>Bạn chịu trách nhiệm giữ mật khẩu và mọi hoạt động trong không gian của mình, kể cả của các thành viên bạn thêm vào.</p>
      <h2 className="text-lg font-semibold">2. Chi phí</h2>
      <p>Dịch vụ miễn phí. Ủng hộ là tự nguyện, không đổi lấy quyền lợi hay tính năng nào và không hoàn lại.</p>
      <h2 className="text-lg font-semibold">3. Giới hạn</h2>
      <p>Một số công cụ tốn tài nguyên máy chủ (ví dụ tạo ảnh AI) có giới hạn số lần mỗi ngày.</p>
      <h2 className="text-lg font-semibold">4. Sử dụng hợp lệ</h2>
      <p>Không dùng dịch vụ để làm việc trái pháp luật, tấn công hệ thống khác hoặc cố truy cập dữ liệu của người khác. Tài khoản vi phạm có thể bị khóa.</p>
      <h2 className="text-lg font-semibold">5. Dịch vụ</h2>
      <p>Chúng tôi cố gắng giữ dịch vụ ổn định nhưng không cam kết không gián đoạn. Hãy giữ bản sao các tài liệu quan trọng.</p>
    </main>
  );
}
