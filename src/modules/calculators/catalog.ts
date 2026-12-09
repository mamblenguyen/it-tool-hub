/** Danh sách tiện ích công khai ở /tinh. Thuần (không import server) nên menu ở client cũng dùng được. */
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

