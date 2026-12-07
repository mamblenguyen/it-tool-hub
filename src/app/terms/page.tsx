import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Điều khoản sử dụng" };

// Bản nháp mô tả đúng cách phần mềm đang hoạt động. Chủ nền tảng cần rà soát (thông tin pháp nhân, hoàn tiền...) trước khi bán.
export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-10">
      <Link href="/pricing" className="text-sm text-primary">← Bảng giá</Link>
      <h1 className="text-3xl font-bold">Điều khoản sử dụng</h1>
      <h2 className="text-lg font-semibold">1. Tài khoản</h2>
      <p>Bạn chịu trách nhiệm giữ mật khẩu và mọi hoạt động trong không gian của mình, kể cả của các thành viên bạn thêm vào.</p>
      <h2 className="text-lg font-semibold">2. Gói và thanh toán</h2>
      <p>Gói tính theo tháng hoặc năm, thanh toán bằng chuyển khoản và được kích hoạt sau khi quản trị viên xác nhận đã nhận tiền. Gói không tự gia hạn. Đổi sang gói khác có hiệu lực từ ngày duyệt; thời gian còn lại của gói cũ không được cộng dồn.</p>
      <h2 className="text-lg font-semibold">3. Hết hạn</h2>
      <p>Khi hết hạn, các công cụ bị khóa cho đến khi gia hạn. Dữ liệu được giữ lại.</p>
      <h2 className="text-lg font-semibold">4. Sử dụng hợp lệ</h2>
      <p>Không dùng dịch vụ để làm việc trái pháp luật, tấn công hệ thống khác hoặc cố truy cập dữ liệu của người khác. Tài khoản vi phạm có thể bị khóa.</p>
      <h2 className="text-lg font-semibold">5. Dịch vụ</h2>
      <p>Chúng tôi cố gắng giữ dịch vụ ổn định nhưng không cam kết không gián đoạn. Hãy giữ bản sao các tài liệu quan trọng.</p>
    </main>
  );
}
