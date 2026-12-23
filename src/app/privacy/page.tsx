import type { Metadata } from "next";
import Link from "@/components/link";

export const metadata: Metadata = { title: "Chính sách dữ liệu" };

// Bản nháp mô tả đúng cách phần mềm đang lưu dữ liệu. Chủ trang cần rà soát.
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-10">
      <Link href="/" className="text-sm text-primary">← Trang chủ</Link>
      <h1 className="text-3xl font-bold">Chính sách dữ liệu</h1>
      <h2 className="text-lg font-semibold">Dữ liệu được lưu trên máy chủ</h2>
      <p>Họ tên, email, mật khẩu đã băm, nội dung bạn tạo hoặc đồng bộ trong các công cụ (công việc, tài liệu, thu chi, ghi chú, sổ địa chỉ kể cả số điện thoại bạn nhập, lời nhắc...), tiến độ trò chơi, địa chỉ nhận thông báo đẩy nếu bạn bật, và nhật ký truy cập (kèm địa chỉ IP) để bảo mật.</p>
      <p>{process.env.VERCEL ? "Trang chạy trên Vercel, cơ sở dữ liệu do Neon cung cấp. Đây là các dịch vụ của nước ngoài, nên dữ liệu có thể được lưu và xử lý ngoài Việt Nam." : "Dữ liệu nằm trên máy chủ do người vận hành trang quản lý."}</p>
      <p>Trang dùng cookie để giữ phiên đăng nhập.</p>
      <h2 className="text-lg font-semibold">Xử lý trên trình duyệt hoặc dịch vụ ngoài</h2>
      <p>Phần lớn công cụ xử lý tệp ngay trên trình duyệt của bạn. Tạo ảnh AI gửi mô tả và ảnh tham chiếu tới nhà cung cấp mô hình. Mã QR chuyển khoản được tạo bởi img.vietqr.io (gồm số tiền và nội dung chuyển khoản).</p>
      <h2 className="text-lg font-semibold">Ai xem được</h2>
      <p>Thành viên trong cùng không gian thấy dữ liệu của đội. Người dùng khác không thấy được. Người vận hành máy chủ có quyền truy cập kỹ thuật vào cơ sở dữ liệu và chỉ dùng để vận hành, sao lưu, hỗ trợ khi bạn yêu cầu.</p>
      <p>Tài liệu API bạn đặt ở chế độ công khai thì bất kỳ ai có đường dẫn đều đọc được.</p>
      <h2 className="text-lg font-semibold">Xóa dữ liệu</h2>
      <p>Liên hệ quản trị viên để yêu cầu xem, sửa hoặc xóa tài khoản và dữ liệu của bạn.{process.env.CONTACT_EMAIL ? <> Email: <a href={`mailto:${process.env.CONTACT_EMAIL}`} className="text-primary underline">{process.env.CONTACT_EMAIL}</a>.</> : null}</p>
      <p>Đừng nhập thông tin của người khác nếu họ không đồng ý.</p>
    </main>
  );
}
