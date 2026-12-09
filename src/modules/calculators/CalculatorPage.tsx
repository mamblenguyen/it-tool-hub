import Link from "next/link";
import { getCurrentUser } from "@/core/auth/session";

/** Ba mục đầu giữ nguyên vị trí: các trang cũ lấy thông tin theo chỉ số 0, 1, 2. */
export const CALCULATORS = [
  { href: "/tinh/luong", title: "Tính lương thực nhận", description: "Lương gross sang net: bảo hiểm, thuế thu nhập cá nhân, giảm trừ gia cảnh.", group: "Tiền bạc" },
  { href: "/tinh/lai-vay", title: "Tính lãi vay", description: "Lịch trả nợ theo dư nợ giảm dần hoặc trả đều hằng tháng.", group: "Tiền bạc" },
  { href: "/tinh/tien-dien", title: "Tính tiền điện", description: "Tiền điện sinh hoạt theo biểu giá bậc thang mới.", group: "Tiền bạc" },
  { href: "/tinh/lai-kep", title: "Tính lãi kép, tiết kiệm", description: "Gửi tiết kiệm bao lâu thì được bao nhiêu, hoặc mỗi tháng cần góp bao nhiêu để đạt mục tiêu.", group: "Tiền bạc" },
  { href: "/tinh/phan-tram", title: "Tính phần trăm, giảm giá", description: "Tính %, tăng giảm bao nhiêu %, giá sau giảm giá và VAT.", group: "Tiền bạc" },
  { href: "/tinh/ty-gia", title: "Quy đổi tiền tệ", description: "Đổi VND, USD, EUR, JPY và hơn 150 đồng tiền theo tỷ giá cập nhật mỗi ngày.", group: "Tiền bạc" },
  { href: "/tinh/bmi", title: "Tính BMI", description: "Chỉ số khối cơ thể, phân loại theo chuẩn châu Á và cân nặng khỏe mạnh cho chiều cao của bạn.", group: "Đời sống" },
  { href: "/tinh/tuoi", title: "Tính tuổi, ngày cách nhau", description: "Tuổi chính xác, tuổi âm lịch, đếm ngược sinh nhật, khoảng cách giữa hai ngày.", group: "Đời sống" },
  { href: "/tinh/doi-don-vi", title: "Đổi đơn vị", description: "Chiều dài, khối lượng, nhiệt độ, diện tích (sào, công), thể tích, tốc độ.", group: "Đời sống" },
  { href: "/tinh/gpa", title: "Tính điểm GPA", description: "Điểm trung bình học kỳ và tích lũy, quy đổi hệ 10 sang hệ 4, điểm cần đạt kỳ tới.", group: "Học tập" },
  { href: "/tinh/emoji", title: "Bảng emoji", description: "Tìm bằng tiếng Việt, bấm là chép, soạn nhiều emoji một lần.", group: "Học tập" },
] as const;

export const CALCULATOR_GROUPS = ["Tiền bạc", "Đời sống", "Học tập"] as const;

/** Khung chung của các tiện ích công khai: người chưa đăng nhập thấy lời mời dùng Hub. */
export async function CalculatorPage({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:px-8">
      <nav aria-label="Các tiện ích" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link href="/tinh" className="font-medium text-primary hover:underline">← Tất cả tiện ích</Link>
        {CALCULATORS.map((c) => (
          <Link key={c.href} href={c.href} aria-current={c.title === title ? "page" : undefined} className={c.title === title ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground hover:underline"}>
            {c.title}
          </Link>
        ))}
      </nav>
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
      {!user && (
        <p className="rounded-xl border bg-card p-4 text-sm">
          Muốn được nhắc đóng tiền điện, ghi sổ thu chi, xem lịch âm? <Link href="/pricing" className="font-medium text-primary underline">Dùng IT Tool Hub</Link>
        </p>
      )}
    </main>
  );
}
