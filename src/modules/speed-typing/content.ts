/**
 * Nội dung bài gõ và các cấp độ của Speed Typing. Câu chữ viết riêng cho Hub
 * (chủ đề lưu trú, công nghệ, công việc văn phòng).
 */

export type Language = "vi" | "en" | "code";

/* --------------------------------- Kho từ --------------------------------- */

const VI_WORDS_EASY =
  "và là có không một những người được cho với này các đã đến khi để của trong ra làm nhà phòng khách đi về ngày giờ năm tháng tốt mới nhỏ lớn cao thấp nhanh chậm xanh đỏ vàng trắng đen hay vui ăn uống ngủ học chơi nghe nói đọc viết mở đóng gửi nhận mua bán thuê trả tiền giá việc bạn tôi anh chị em con cha mẹ ông bà sáng trưa chiều tối nay mai qua xe đường phố biển núi sông hồ cây hoa trời mưa nắng gió lạnh nóng".split(
    " ",
  );
const VI_WORDS =
  "khách sạn đặt phòng nhận phòng trả phòng hợp đồng thanh toán chuyển khoản hóa đơn dịch vụ tiện nghi máy lạnh nước nóng ban công cửa sổ thang máy bãi đỗ xe lễ tân quản lý nhân viên dọn dẹp vệ sinh bảo trì sửa chữa kiểm tra xác nhận hủy bỏ hoàn tiền đặt cọc khuyến mãi giảm giá đánh giá phản hồi hài lòng chất lượng an toàn yên tĩnh sạch sẽ tiện lợi trung tâm thành phố du lịch kỳ nghỉ cuối tuần lịch trình hành lý điện thoại tin nhắn thông báo hướng dẫn quy định nội quy phần mềm ứng dụng trang web tài khoản mật khẩu đăng nhập dữ liệu máy chủ cơ sở dữ liệu giao diện chức năng kiểm thử triển khai cập nhật phiên bản bảo mật sao lưu hệ thống mạng internet báo cáo kế hoạch dự án công việc cuộc họp đồng nghiệp khách hàng đối tác".split(
    " ",
  );
const EN_WORDS_EASY =
  "the and you that was for are with his they at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part".split(
    " ",
  );
const EN_WORDS =
  "booking guest room check payment invoice deposit refund review service balcony window elevator parking reception manager cleaning repair request confirm cancel discount schedule luggage message notice policy software application website account password login database server interface feature testing deploy release update security backup network report project meeting colleague customer partner quality comfortable quiet location weekend journey available request response function variable component pipeline monitor latency storage browser keyboard practice accuracy improve focus rhythm steady progress challenge".split(
    " ",
  );

/* --------------------------------- Kho câu --------------------------------- */

const VI_SENTENCES = [
  "Khách đặt phòng qua ứng dụng sẽ nhận được email xác nhận trong vòng năm phút.",
  "Giờ nhận phòng bắt đầu từ 14 giờ và giờ trả phòng trước 12 giờ trưa hôm sau.",
  "Vui lòng giữ yên lặng sau 22 giờ để không làm phiền những vị khách khác.",
  "Phòng đôi hướng biển có ban công rộng, bồn tắm và bữa sáng miễn phí.",
  "Nhân viên lễ tân luôn sẵn sàng hỗ trợ quý khách hai mươi bốn giờ mỗi ngày.",
  "Mỗi sáng thứ Hai, cả nhóm họp nhanh mười lăm phút để chốt kế hoạch tuần.",
  "Trước khi triển khai bản mới, chúng ta phải chạy đầy đủ các bài kiểm thử.",
  "Dữ liệu khách hàng được sao lưu tự động lúc nửa đêm và mã hóa an toàn.",
  "Một hệ thống tốt là hệ thống dễ đọc, dễ sửa và dễ kiểm tra khi có sự cố.",
  "Hợp đồng chỉ có hiệu lực khi hai bên đã ký và đóng dấu đầy đủ.",
  "Nếu hủy phòng trước ba ngày, khách được hoàn lại toàn bộ tiền đặt cọc.",
  "Bộ phận buồng phòng kiểm tra khăn, nước uống và đồ dùng sau mỗi lượt khách.",
  "Hãy đặt mật khẩu dài, khó đoán và không dùng chung cho nhiều tài khoản.",
  "Gõ phím đúng tư thế giúp đôi tay đỡ mỏi và tốc độ tăng đều mỗi ngày.",
  "Thành công không đến từ một ngày, mà từ những thói quen nhỏ được lặp lại.",
  "Đội kỹ thuật đã sửa xong lỗi đăng nhập và phát hành bản vá vào tối qua.",
  "Khách đánh giá năm sao vì phòng sạch, yên tĩnh và chủ nhà rất thân thiện.",
  "Báo cáo doanh thu tháng này cho thấy công suất phòng tăng đáng kể.",
  "Muốn gõ nhanh, trước hết phải gõ chính xác rồi mới tăng dần tốc độ.",
  "Mỗi dòng mã được viết hôm nay là món nợ hoặc món quà cho người bảo trì ngày mai.",
];
const VI_NUMBER_SENTENCES = [
  "Giá phòng cuối tuần là 1.250.000đ/đêm, đã gồm 10% thuế VAT.",
  "Đơn đặt phòng #A3021 nhận phòng ngày 24/12/2026 lúc 14:00.",
  "Tổng tiền 3 đêm: 3 x 850.000đ = 2.550.000đ, đặt cọc trước 30%.",
  "Hotline hỗ trợ: 0909 365 365 (8:00 - 22:00), email: hotro@365home.vn.",
  "Phòng 302 có diện tích 35m², tầng 3, cách biển khoảng 200m.",
  "Mã giảm giá HE2026 giảm 15% cho đơn từ 2 đêm trở lên.",
  "Ngày 05/01/2027, hệ thống bảo trì từ 01:00 đến 03:30 sáng.",
  "Hóa đơn số 0001527 gồm 2 phòng, 4 khách, tổng cộng 4.800.000đ.",
  "Tỷ lệ lấp đầy quý 3 đạt 87,5%, tăng 12% so với cùng kỳ.",
  "Wifi: 365home_guest / mật khẩu: Chao@2026!",
];
const EN_SENTENCES = [
  "Guests who book through the app receive a confirmation email within five minutes.",
  "Check-in starts at two in the afternoon, and check-out is before noon.",
  "Please keep noise to a minimum after ten so other guests can rest.",
  "The double room has a sea view, a wide balcony, and free breakfast.",
  "Before every release, the team runs the full test suite and reviews the logs.",
  "Good software is easy to read, easy to change, and easy to debug.",
  "Customer data is backed up every night and encrypted at rest.",
  "Accuracy comes first; speed will follow once your fingers learn the rhythm.",
  "A short daily practice beats a long session once a month.",
  "Keep your wrists relaxed, your back straight, and your eyes on the screen.",
  "The support team answered every ticket before the end of the day.",
  "Small habits, repeated every day, quietly turn into real skills.",
  "Clear names and small functions make code a pleasure to maintain.",
  "If a test fails, read the error message slowly before changing anything.",
  "The new booking page loads twice as fast on mobile networks.",
];
const EN_NUMBER_SENTENCES = [
  "Room 302 costs $58 per night, or $350 for a full week.",
  "Order #A3021: check-in on 12/24/2026 at 2:00 PM, 3 guests.",
  "Uptime this quarter reached 99.95%, with 2 short incidents.",
  "The API returns 429 after 100 requests per minute.",
  "Version 2.4.1 fixes 7 bugs and improves load time by 38%.",
  "Call +84 909 365 365 or email support@365home.vn for help.",
  "The server has 8 vCPUs, 32 GB of RAM, and a 500 GB SSD.",
  "Invoice 0001527: 2 rooms x 3 nights = 6 room-nights.",
];
const CODE_SNIPPETS = [
  "const total = nights * pricePerNight;",
  "if (!user) return res.status(401).json({ error: 'Unauthorized' });",
  "const rooms = await db.room.findMany({ where: { available: true } });",
  "SELECT id, name FROM rooms WHERE price < 1000000 ORDER BY price;",
  "export function formatVnd(value: number) { return value.toLocaleString('vi-VN'); }",
  "for (let i = 0; i < items.length; i++) { sum += items[i].qty; }",
  "git checkout -b feature/booking-calendar && git push -u origin HEAD",
  "const [checkIn, setCheckIn] = useState<Date | null>(null);",
  "UPDATE bookings SET status = 'paid' WHERE id = $1 AND amount > 0;",
  "docker compose up -d --build && docker compose logs -f api",
  "type Booking = { id: string; guests: number; nights: number };",
  "const isWeekend = [0, 6].includes(date.getDay());",
  "curl -X POST https://api.365home.vn/v1/bookings -H 'Content-Type: application/json'",
  "router.get('/rooms/:id', async (req, res) => res.json(await getRoom(req.params.id)));",
  "CREATE INDEX idx_bookings_room ON bookings (room_id, check_in);",
  "const discount = coupon?.percent ? price * (coupon.percent / 100) : 0;",
];

/* --------------------------------- Sinh bài --------------------------------- */

/** Bộ sinh số giả ngẫu nhiên có hạt giống (để test lặp lại được). */
export function seededRandom(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const pick = <T,>(list: readonly T[], rnd: () => number) => list[Math.floor(rnd() * list.length)];

function shuffled<T>(list: readonly T[], rnd: () => number): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export type ContentKind = "easy-words" | "words" | "sentences" | "numbers" | "mixed" | "code";

export type GenerateOptions = {
  language: Language;
  kind: ContentKind;
  /** Số ký tự tối thiểu cần sinh */
  minLength: number;
  /** Thêm dấu câu ngẫu nhiên vào bài dạng từ (luyện tự do) */
  punctuation?: boolean;
  /** Thêm số ngẫu nhiên vào bài dạng từ (luyện tự do) */
  numbers?: boolean;
  seed?: number;
};

function decorate(word: string, options: GenerateOptions, rnd: () => number, first: boolean): string {
  let w = word;
  if (options.numbers && rnd() < 0.12) w = String(Math.floor(rnd() * 1000));
  if (options.punctuation) {
    if (first || rnd() < 0.08) w = w[0].toLocaleUpperCase() + w.slice(1);
    const r = rnd();
    if (r < 0.06) w += ",";
    else if (r < 0.09) w += ".";
    else if (r < 0.1) w += "?";
    else if (r < 0.11) w = `(${w})`;
  }
  return w;
}

export function generateText(options: GenerateOptions): string {
  const rnd = seededRandom(options.seed ?? Math.floor(Math.random() * 2 ** 31));
  const parts: string[] = [];
  let length = 0;
  const push = (piece: string) => {
    parts.push(piece);
    length += piece.length + 1;
  };

  if (options.language === "code" || options.kind === "code") {
    while (length < options.minLength) for (const snippet of shuffled(CODE_SNIPPETS, rnd)) if (length < options.minLength) push(snippet);
    return parts.join(" ");
  }

  const vi = options.language === "vi";
  if (options.kind === "easy-words" || options.kind === "words") {
    const bank = options.kind === "easy-words" ? (vi ? VI_WORDS_EASY : EN_WORDS_EASY).filter((w) => w.length <= 5) : [...(vi ? VI_WORDS : EN_WORDS), ...(vi ? VI_WORDS_EASY : EN_WORDS_EASY)];
    let previous = "";
    while (length < options.minLength) {
      let word = pick(bank, rnd);
      if (word === previous) word = pick(bank, rnd);
      previous = word;
      push(decorate(word, options, rnd, parts.length === 0));
    }
    return parts.join(" ");
  }

  const sentences = vi ? VI_SENTENCES : EN_SENTENCES;
  const numbered = vi ? VI_NUMBER_SENTENCES : EN_NUMBER_SENTENCES;
  const bank = options.kind === "numbers" ? numbered : options.kind === "mixed" ? [...sentences, ...numbered, ...CODE_SNIPPETS.slice(0, 6)] : sentences;
  while (length < options.minLength) for (const sentence of shuffled(bank, rnd)) if (length < options.minLength) push(sentence);
  return parts.join(" ");
}

/* --------------------------------- Cấp độ --------------------------------- */

export type Level = {
  id: number;
  name: string;
  description: string;
  kind: ContentKind;
  /** Ngôn ngữ cố định của cấp (cấp Lập trình viên luôn là code) */
  fixedLanguage?: Language;
  /** Tốc độ mục tiêu để qua cấp — cũng là tốc độ của "bóng" chạy đua */
  targetWpm: number;
  minAccuracy: number;
  seconds: number;
};

export const LEVELS: Level[] = [
  { id: 1, name: "Khởi động", description: "Từ ngắn, thường gặp, không dấu câu", kind: "easy-words", targetWpm: 20, minAccuracy: 92, seconds: 30 },
  { id: 2, name: "Làm quen", description: "Từ vựng công việc, đủ độ dài", kind: "words", targetWpm: 30, minAccuracy: 92, seconds: 45 },
  { id: 3, name: "Câu ngắn", description: "Câu hoàn chỉnh, chữ hoa và dấu câu", kind: "sentences", targetWpm: 38, minAccuracy: 93, seconds: 60 },
  { id: 4, name: "Số & ký hiệu", description: "Giá tiền, ngày giờ, mã đơn, email", kind: "numbers", targetWpm: 42, minAccuracy: 93, seconds: 60 },
  { id: 5, name: "Tăng tốc", description: "Câu dài, giữ nhịp đều", kind: "sentences", targetWpm: 52, minAccuracy: 94, seconds: 60 },
  { id: 6, name: "Chuyên nghiệp", description: "Văn bản trộn câu, số và ký hiệu", kind: "mixed", targetWpm: 62, minAccuracy: 95, seconds: 90 },
  { id: 7, name: "Lập trình viên", description: "Code thật: ngoặc, dấu chấm phẩy, toán tử", kind: "code", fixedLanguage: "code", targetWpm: 48, minAccuracy: 95, seconds: 60 },
  { id: 8, name: "Siêu tốc", description: "Thử thách cuối: tốc độ của người gõ chuyên nghiệp", kind: "mixed", targetWpm: 80, minAccuracy: 96, seconds: 60 },
];

/** Xếp hạng theo WPM. */
export function speedRank(wpm: number): { name: string; color: string } {
  if (wpm >= 100) return { name: "Huyền thoại", color: "text-fuchsia-300" };
  if (wpm >= 80) return { name: "Siêu tốc", color: "text-violet-300" };
  if (wpm >= 60) return { name: "Chuyên nghiệp", color: "text-sky-300" };
  if (wpm >= 45) return { name: "Thành thạo", color: "text-emerald-300" };
  if (wpm >= 30) return { name: "Khá", color: "text-lime-300" };
  if (wpm >= 15) return { name: "Đang tiến bộ", color: "text-amber-300" };
  return { name: "Mới bắt đầu", color: "text-slate-300" };
}

export const passed = (level: Level, wpm: number, accuracy: number) => wpm >= level.targetWpm && accuracy >= level.minAccuracy;
