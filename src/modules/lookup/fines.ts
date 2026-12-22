/**
 * Mức phạt các lỗi thường gặp: Nghị định 168/2024/NĐ-CP (đối chiếu bản gốc trên datafiles.chinhphu.vn), đã tính thay đổi
 * của Nghị định 238/2026/NĐ-CP (hiệu lực 15/8/2026). Mức tiền áp dụng cho cá nhân. CẬP NHẬT khi có nghị định mới.
 */
export const FINES_UPDATED = "12/2026";

export type Vehicle = "car" | "bike";
export type Fine = { vehicle: Vehicle; topic: string; title: string; min: number; max: number; points?: number; ban?: string; ref: string; warning?: boolean };

const f = (vehicle: Vehicle) => (topic: string, title: string, min: number, max: number, ref: string, extra: Partial<Fine> = {}): Fine => ({ vehicle, topic, title, min: min * 1000, max: max * 1000, ref, ...extra });
const car = f("car");
const bike = f("bike");
const BAN = "Tước bằng lái 22–24 tháng";

export const FINES: Fine[] = [
  car("Nồng độ cồn", "Nồng độ cồn chưa vượt 50 mg/100 ml máu hoặc 0,25 mg/l khí thở", 6000, 8000, "Điều 6 khoản 6c", { points: 4 }),
  car("Nồng độ cồn", "Nồng độ cồn trên 50 đến 80 mg/100 ml máu (trên 0,25 đến 0,4 mg/l khí thở)", 18000, 20000, "Điều 6 khoản 9a", { points: 10 }),
  car("Nồng độ cồn", "Nồng độ cồn trên 80 mg/100 ml máu (trên 0,4 mg/l khí thở), hoặc không chấp hành kiểm tra", 30000, 40000, "Điều 6 khoản 11a, 11b", { ban: BAN }),
  car("Tốc độ", "Quá tốc độ từ 5 đến dưới 10 km/h", 800, 1000, "Điều 6 khoản 3a"),
  car("Tốc độ", "Quá tốc độ từ 10 đến 20 km/h", 4000, 6000, "Điều 6 khoản 5đ", { points: 2 }),
  car("Tốc độ", "Quá tốc độ trên 20 đến 35 km/h", 6000, 8000, "Điều 6 khoản 6a", { points: 4 }),
  car("Tốc độ", "Quá tốc độ trên 35 km/h", 12000, 14000, "Điều 6 khoản 7a", { points: 6 }),
  car("Đèn và hiệu lệnh", "Vượt đèn đỏ, vượt đèn vàng sai quy định (không chấp hành đèn tín hiệu)", 18000, 20000, "Điều 6 khoản 9b", { points: 4 }),
  car("Làn đường, chiều đi", "Đi không đúng phần đường, làn đường", 4000, 6000, "Điều 6 khoản 5b", { points: 2 }),
  car("Làn đường, chiều đi", "Đi ngược chiều đường một chiều hoặc đường cấm đi ngược chiều", 18000, 20000, "Điều 6 khoản 9d", { points: 4 }),
  car("Làn đường, chiều đi", "Đi ngược chiều, lùi hoặc quay đầu xe trên đường cao tốc", 30000, 40000, "Điều 6 khoản 11đ", { points: 10 }),
  car("Làn đường, chiều đi", "Chuyển làn không có tín hiệu báo trước hoặc không đúng nơi cho phép", 600, 800, "Điều 6 khoản 2a"),
  car("Làn đường, chiều đi", "Chuyển hướng không bật tín hiệu báo rẽ, không quan sát", 800, 1000, "Điều 6 khoản 3c"),
  car("Điện thoại, an toàn", "Dùng tay cầm điện thoại khi xe đang chạy", 4000, 6000, "Điều 6 khoản 5h", { points: 4 }),
  car("Điện thoại, an toàn", "Không thắt dây an toàn", 800, 1000, "Điều 6 khoản 3k"),
  car("Điện thoại, an toàn", "Chở người không thắt dây an toàn", 800, 1000, "Điều 6 khoản 3l"),
  car("Điện thoại, an toàn", "Để trẻ dưới 10 tuổi, cao dưới 1,35 m ngồi cùng hàng ghế người lái (trừ xe một hàng ghế)", 800, 1000, "Điều 6 khoản 3m"),
  car("Điện thoại, an toàn", "Không dùng thiết bị an toàn phù hợp cho trẻ dưới 10 tuổi, cao dưới 1,35 m (xe không kinh doanh vận tải khách)", 0, 0, "Điều 6 khoản 1a (bổ sung bởi NĐ 238/2026)", { warning: true }),
  car("Dừng, đỗ", "Dừng, đỗ sát lề không đúng, ngược chiều, trên đường ngoài đô thị có lề rộng", 600, 800, "Điều 6 khoản 2d, 2đ"),
  car("Dừng, đỗ", "Đỗ nơi có biển cấm đỗ; dừng, đỗ gần giao lộ, điểm đón trả khách, cổng cơ quan", 800, 1000, "Điều 6 khoản 3đ, 3e"),
  car("Giấy tờ", "Không có giấy phép lái xe, hoặc giấy phép bị trừ hết điểm, hết hạn từ 1 năm trở lên", 18000, 20000, "Điều 18 khoản 9"),
  car("Giấy tờ", "Giấy phép lái xe hết hạn dưới 1 năm", 8000, 10000, "Điều 18 khoản 8a"),
  car("Giấy tờ", "Không có chứng nhận đăng ký xe hoặc đăng ký đã hết hạn", 2000, 3000, "Điều 13 khoản 4a", { points: 2 }),
  car("Giấy tờ", "Đăng kiểm hết hạn dưới 1 tháng", 3000, 4000, "Điều 13 khoản 5a", { points: 2 }),
  car("Giấy tờ", "Không có đăng kiểm hoặc hết hạn từ 1 tháng trở lên", 4000, 6000, "Điều 13 khoản 6b", { points: 2 }),
  car("Giấy tờ", "Không có hoặc không mang bảo hiểm bắt buộc còn hiệu lực", 400, 600, "Điều 18 khoản 4b, 4c"),
  car("Tai nạn", "Gây tai nạn rồi không dừng lại, không cứu giúp, không trình báo", 16000, 18000, "Điều 6 khoản 8", { points: 6 }),

  bike("Nồng độ cồn", "Nồng độ cồn chưa vượt 50 mg/100 ml máu hoặc 0,25 mg/l khí thở", 2000, 3000, "Điều 7 khoản 6a", { points: 4 }),
  bike("Nồng độ cồn", "Nồng độ cồn trên 50 đến 80 mg/100 ml máu (trên 0,25 đến 0,4 mg/l khí thở)", 6000, 8000, "Điều 7 khoản 8b", { points: 10 }),
  bike("Nồng độ cồn", "Nồng độ cồn trên 80 mg/100 ml máu (trên 0,4 mg/l khí thở), hoặc không chấp hành kiểm tra", 8000, 10000, "Điều 7 khoản 9d, 9đ", { ban: BAN }),
  bike("Tốc độ", "Quá tốc độ từ 5 đến dưới 10 km/h", 400, 600, "Điều 7 khoản 2b"),
  bike("Tốc độ", "Quá tốc độ từ 10 đến 20 km/h", 800, 1000, "Điều 7 khoản 4a"),
  bike("Tốc độ", "Quá tốc độ trên 20 km/h", 6000, 8000, "Điều 7 khoản 8a", { points: 4 }),
  bike("Đèn và hiệu lệnh", "Vượt đèn đỏ, vượt đèn vàng sai quy định (không chấp hành đèn tín hiệu)", 4000, 6000, "Điều 7 khoản 7c", { points: 4 }),
  bike("Làn đường, chiều đi", "Đi không đúng phần đường, làn đường", 600, 800, "Điều 7 khoản 3d"),
  bike("Làn đường, chiều đi", "Đi ngược chiều; đi trên vỉa hè", 4000, 6000, "Điều 7 khoản 7a", { points: 2 }),
  bike("Làn đường, chiều đi", "Đi vào đường cao tốc", 4000, 6000, "Điều 7 khoản 7b", { points: 6 }),
  bike("Làn đường, chiều đi", "Chuyển làn không có tín hiệu báo trước hoặc không đúng nơi cho phép", 200, 400, "Điều 7 khoản 1e"),
  bike("Làn đường, chiều đi", "Chuyển hướng không bật tín hiệu báo rẽ, không quan sát", 600, 800, "Điều 7 khoản 3a"),
  bike("Điện thoại, an toàn", "Dùng điện thoại, tai nghe, ô (dù) khi đang lái", 800, 1000, "Điều 7 khoản 4đ", { points: 4 }),
  bike("Điện thoại, an toàn", "Không đội mũ bảo hiểm hoặc không cài quai đúng cách", 400, 600, "Điều 7 khoản 2h"),
  bike("Điện thoại, an toàn", "Chở người ngồi sau không đội mũ bảo hiểm đúng cách", 400, 600, "Điều 7 khoản 2i"),
  bike("Điện thoại, an toàn", "Chở theo 2 người (trừ trẻ dưới 12 tuổi, người bệnh đi cấp cứu…)", 400, 600, "Điều 7 khoản 2g"),
  bike("Điện thoại, an toàn", "Chở theo từ 3 người trở lên", 600, 800, "Điều 7 khoản 3b", { points: 2 }),
  bike("Điện thoại, an toàn", "Lạng lách, đánh võng", 8000, 10000, "Điều 7 khoản 9a", { ban: "Tước bằng lái 10–12 tháng" }),
  bike("Dừng, đỗ", "Dừng, đỗ sai quy định (trên đường ngoài đô thị, giao lộ, nơi cấm)", 400, 600, "Điều 7 khoản 2a, 2e"),
  bike("Giấy tờ", "Xe đến 125 cm³ (hoặc đến 11 kW): không có giấy phép lái xe", 2000, 4000, "Điều 18 khoản 5a"),
  bike("Giấy tờ", "Xe trên 125 cm³ (hoặc trên 11 kW): không có giấy phép lái xe", 6000, 8000, "Điều 18 khoản 7b"),
  bike("Giấy tờ", "Không có chứng nhận đăng ký xe hoặc đăng ký đã hết hạn", 2000, 3000, "Điều 14 khoản 2a", { points: 2 }),
  bike("Giấy tờ", "Không có bảo hiểm bắt buộc còn hiệu lực", 200, 300, "Điều 18 khoản 2b"),
];
