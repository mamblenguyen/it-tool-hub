import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Chính sách dữ liệu" };

// Bản nháp mô tả đúng cách phần mềm đang lưu dữ liệu. Chủ nền tảng cần rà soát trước khi bán.
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-10">
      <Link href="/pricing" className="text-sm text-primary">← Bảng giá</Link>
      <h1 className="text-3xl font-bold">Chính sách dữ liệu</h1>
      <h2 className="text-lg font-semibold">Dữ liệu được lưu trên máy chủ</h2>
      <p>Họ tên, email, số điện thoại, mật khẩu đã băm, đơn hàng, nội dung bạn tạo trong Công việc và Tài liệu API, tiến độ trò chơi, và nhật ký truy cập (kèm địa chỉ IP) để bảo mật.</p>
      <h2 className="text-lg font-semibold">Xử lý trên trình duyệt hoặc dịch vụ ngoài</h2>
      <p>Phần lớn công cụ xử lý tệp ngay trên trình duyệt của bạn. Tạo ảnh AI gửi mô tả và ảnh tham chiếu tới nhà cung cấp mô hình. Mã QR chuyển khoản được tạo bởi img.vietqr.io (gồm số tiền và mã đơn).</p>
      <h2 className="text-lg font-semibold">Ai xem được</h2>
      <p>Thành viên trong cùng không gian thấy dữ liệu của đội. Khách hàng khác không thấy được. Người vận hành máy chủ có quyền truy cập kỹ thuật vào cơ sở dữ liệu và chỉ dùng để vận hành, sao lưu, hỗ trợ khi bạn yêu cầu.</p>
      <p>Tài liệu API bạn đặt ở chế độ công khai thì bất kỳ ai có đường dẫn đều đọc được.</p>
      <h2 className="text-lg font-semibold">Xóa dữ liệu</h2>
      <p>Liên hệ quản trị viên để yêu cầu xóa tài khoản và dữ liệu.</p>
    </main>
  );
}
