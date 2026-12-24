/** Danh sách tiện ích công khai ở /tinh. Thuần (không import server) nên menu ở client cũng dùng được. */
/** Ba mục đầu giữ nguyên vị trí: các trang cũ lấy thông tin theo chỉ số 0, 1, 2. */
export const CALCULATORS = [
  { href: "/tinh/luong", title: "Tính lương thực nhận", description: "Lương gross sang net: bảo hiểm, thuế thu nhập cá nhân, giảm trừ gia cảnh.", group: "Tiền bạc" },
  { href: "/tinh/lai-vay", title: "Tính lãi vay", description: "Lịch trả nợ theo dư nợ giảm dần hoặc trả đều hằng tháng.", group: "Tiền bạc" },
  { href: "/tinh/tien-dien", title: "Tính tiền điện", description: "Tiền điện sinh hoạt theo biểu giá bậc thang mới.", group: "Tiền bạc" },
  { href: "/tinh/lai-kep", title: "Tính lãi kép, tiết kiệm", description: "Gửi tiết kiệm bao lâu thì được bao nhiêu, hoặc mỗi tháng cần góp bao nhiêu để đạt mục tiêu.", group: "Tiền bạc" },
  { href: "/tinh/phan-tram", title: "Tính phần trăm, giảm giá", description: "Tính %, tăng giảm bao nhiêu %, giá sau giảm giá và VAT.", group: "Tiền bạc" },
  { href: "/tinh/ty-gia", title: "Quy đổi tiền tệ", description: "Đổi VND, USD, EUR, JPY và hơn 150 đồng tiền theo tỷ giá cập nhật mỗi ngày.", group: "Tiền bạc" },
  { href: "/tinh/bmi", title: "Tính BMI", description: "Chỉ số khối cơ thể, phân loại theo chuẩn châu Á và cân nặng khỏe mạnh cho chiều cao của bạn.", group: "Sức khỏe" },
  { href: "/tinh/tuoi", title: "Tính tuổi, ngày cách nhau", description: "Tuổi chính xác, tuổi âm lịch, đếm ngược sinh nhật, khoảng cách giữa hai ngày.", group: "Đời sống" },
  { href: "/tinh/doi-don-vi", title: "Đổi đơn vị", description: "Chiều dài, khối lượng, nhiệt độ, diện tích (sào, công), thể tích, tốc độ.", group: "Đời sống" },
  { href: "/tinh/gpa", title: "Tính điểm GPA", description: "Điểm trung bình học kỳ và tích lũy, quy đổi hệ 10 sang hệ 4, điểm cần đạt kỳ tới.", group: "Công việc & học tập" },
  { href: "/tinh/emoji", title: "Bảng emoji", description: "Tìm bằng tiếng Việt, bấm là chép, soạn nhiều emoji một lần.", group: "Công việc & học tập" },
  { href: "/tinh/may-tinh", title: "Máy tính khoa học", description: "Máy tính bỏ túi trên web: phần trăm, lũy thừa, căn, lượng giác, có lịch sử phép tính.", group: "Công việc & học tập" },
  { href: "/tinh/doc-so", title: "Đọc số thành chữ", description: "Đổi số tiền, diện tích, khối lượng thành chữ tiếng Việt và tiếng Anh để ghi phiếu thu, hợp đồng, hóa đơn.", group: "Tiền bạc" },
  { href: "/tinh/tra-gop", title: "Tính lãi thật khi trả góp", description: "Mua trả góp thật ra chịu lãi bao nhiêu một năm, đắt hơn mua thẳng bao nhiêu.", group: "Tiền bạc" },
  { href: "/tinh/so-gia", title: "So sánh giá theo đơn vị", description: "Gói nào rẻ hơn khi khác khối lượng: tính đơn giá và phần trăm chênh lệch.", group: "Tiền bạc" },
  { href: "/tinh/tien-xang", title: "Tính tiền xăng chuyến đi", description: "Nhiên liệu cần, tổng chi phí và mỗi người góp bao nhiêu.", group: "Đời sống" },
  { href: "/tinh/vat-lieu", title: "Tính gạch lát, sơn tường", description: "Cần bao nhiêu viên gạch, mấy hộp, bao nhiêu lít sơn cho một căn phòng.", group: "Đời sống" },
  { href: "/tinh/quet-qr", title: "Quét mã QR", description: "Quét bằng camera hoặc ảnh: mở liên kết, xem mã chuyển khoản, lấy mật khẩu Wi-Fi.", group: "Đời sống" },
  { href: "/tinh/loi-chuc", title: "Lời chúc theo dịp", description: "Lời chúc sinh nhật, đám cưới, tân gia, Tết cho bạn bè, gia đình, sếp; điền tên rồi chép.", group: "Đời sống" },
  { href: "/tinh/lich-am", title: "Đổi ngày âm dương", description: "Đổi dương lịch sang âm lịch và ngược lại, xem can chi của ngày và ngày lễ.", group: "Đời sống" },
  { href: "/tinh/dem-gio", title: "Đếm ngược, bấm giờ", description: "Hẹn giờ có chuông, đồng hồ bấm giờ theo vòng và Pomodoro.", group: "Đời sống" },
  { href: "/tinh/calo", title: "Tính calo và nước uống", description: "Năng lượng cần mỗi ngày (BMR, TDEE), mức ăn để giảm hay tăng cân, lượng nước nên uống.", group: "Sức khỏe" },
  { href: "/tinh/du-sinh", title: "Tính ngày dự sinh", description: "Ngày dự sinh, tuổi thai theo tuần và các mốc khám quan trọng.", group: "Sức khỏe" },
  { href: "/tinh/chu-ky", title: "Tính chu kỳ kinh nguyệt", description: "Dự đoán kỳ kinh tới, ngày rụng trứng và khoảng dễ thụ thai.", group: "Sức khỏe" },
  { href: "/tinh/giac-ngu", title: "Tính giờ đi ngủ", description: "Nên ngủ và dậy lúc nào để trọn chu kỳ 90 phút, thức dậy đỡ mệt.", group: "Sức khỏe" },
  { href: "/tinh/ngay-cong", title: "Đếm ngày công, ngày phép", description: "Số ngày làm việc đã trừ lễ, Tết, nghỉ bù và số ngày phép năm được hưởng.", group: "Công việc & học tập" },
  { href: "/tinh/mui-gio", title: "Đổi múi giờ", description: "Xem cùng một thời điểm ở Việt Nam, Nhật, Mỹ, châu Âu để hẹn họp cho đúng.", group: "Công việc & học tập" },
  { href: "/tinh/nghi-le", title: "Lịch nghỉ lễ", description: "Còn bao lâu đến kỳ nghỉ, nghỉ mấy ngày, xin phép ngày nào để được nghỉ dài hơn.", group: "Tra cứu" },
  { href: "/tinh/xo-so", title: "Kết quả và dò vé số", description: "Xổ số ba miền mới nhất, nhập số vé để biết trúng giải nào.", group: "Tra cứu" },
  { href: "/tinh/gia-hom-nay", title: "Giá vàng, xăng, tỷ giá hôm nay", description: "Giá vàng trong nước, xăng dầu Petrolimex và tỷ giá ngoại tệ gom một trang.", group: "Tra cứu" },
  { href: "/tinh/lich-cat-dien", title: "Tra lịch cắt điện", description: "Chọn tỉnh, thành để mở đúng trang tra cứu và tổng đài của điện lực phục vụ bạn.", group: "Tra cứu" },
  { href: "/tinh/phat-giao-thong", title: "Tra mức phạt giao thông", description: "Mức phạt, trừ điểm bằng lái cho các lỗi ô tô và xe máy thường gặp.", group: "Tra cứu" },
  { href: "/tinh/bien-so", title: "Tra biển số xe", description: "Đầu số biển xe thuộc tỉnh, thành nào sau sáp nhập, và tra ngược mã theo tên tỉnh.", group: "Tra cứu" },
  { href: "/tinh/sap-nhap", title: "Tra xã, phường sau sáp nhập", description: "Địa chỉ cũ nay thuộc phường, xã nào và phường, xã mới gồm những đâu.", group: "Tra cứu" },
] as const;

export const CALCULATOR_GROUPS = ["Tra cứu", "Tiền bạc", "Đời sống", "Sức khỏe", "Công việc & học tập"] as const;


/** Thông tin một tiện ích theo đường dẫn (gõ sai đường dẫn thì TypeScript báo ngay). */
export const calculator = (href: (typeof CALCULATORS)[number]["href"]) => CALCULATORS.find((c) => c.href === href)!;
