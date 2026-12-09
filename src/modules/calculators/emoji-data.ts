/** Bảng emoji có từ khóa tiếng Việt để tìm. Mỗi mục: "emoji tên,từ khóa,từ khóa". Thuần. */

export type EmojiItem = { char: string; name: string; words: string };
export type EmojiCategory = { id: string; label: string; items: EmojiItem[] };

const parse = (src: string): EmojiItem[] =>
  src
    .trim()
    .split("\n")
    .map((line) => {
      const [char, rest] = line.trim().split(/\s+(.*)/s);
      const [name, ...words] = rest.split(",");
      return { char, name: name.trim(), words: words.join(" ").trim() };
    });

const RAW: { id: string; label: string; src: string }[] = [
  {
    id: "face",
    label: "Mặt cười",
    src: `
😀 Cười toe,vui,hạnh phúc
😃 Cười tươi,vui,mừng
😄 Cười híp mắt,vui vẻ
😁 Cười nhe răng,hào hứng
😆 Cười lớn,haha
😅 Cười toát mồ hôi,ngượng,hú hồn
🤣 Cười lăn,hài,buồn cười
😂 Cười ra nước mắt,hài hước,lol
🙂 Cười nhẹ,mỉm cười
🙃 Mặt lộn ngược,đùa,mỉa mai
😉 Nháy mắt,tinh nghịch
😊 Cười ửng hồng,dễ thương,ngại
😇 Thiên thần,hiền,ngoan
🥰 Yêu thương,mặt tim,thích
😍 Mắt trái tim,mê,yêu
🤩 Mắt sao,choáng ngợp,tuyệt
😘 Gửi nụ hôn,hôn,yêu
😗 Chu môi,hôn
😋 Ngon,thèm,liếm môi
😛 Lè lưỡi,đùa
😜 Nháy mắt lè lưỡi,nghịch
🤪 Điên khùng,tếu
😝 Lè lưỡi nhắm mắt,nghịch
🤗 Ôm,chào,thân thiện
🤭 Che miệng cười,khúc khích
🤫 Suỵt,bí mật,im lặng
🤔 Suy nghĩ,nghĩ ngợi,thắc mắc
🤨 Nhướng mày,nghi ngờ
😐 Mặt trơ,bình thản
😑 Không biểu cảm,chán
😶 Không nói,im lặng
😏 Cười nhếch,tự mãn
😒 Chán nản,khó chịu
🙄 Đảo mắt,chán,bó tay
😬 Nhăn nhó,ngại,lúng túng
😌 Nhẹ nhõm,thanh thản
😔 Buồn,thất vọng
😪 Buồn ngủ,mệt
😴 Ngủ,ngáy,zzz
😷 Đeo khẩu trang,ốm,bệnh
🤒 Sốt,ốm,nhiệt kế
🤕 Băng đầu,đau,thương
🤢 Buồn nôn,ghê
🤮 Nôn,ói
🥵 Nóng,nóng bức
🥶 Lạnh,rét,cóng
🥴 Choáng,say,chóng mặt
😵 Choáng váng,xỉu
🤯 Nổ đầu,sốc,kinh ngạc
🤠 Cao bồi,miền tây
🥳 Tiệc tùng,ăn mừng,sinh nhật
😎 Kính râm,ngầu,cool
🤓 Mọt sách,học giỏi
😕 Bối rối,khó hiểu
😟 Lo lắng
🙁 Hơi buồn
😮 Ngạc nhiên,há miệng
😲 Kinh ngạc,sốc
😳 Đỏ mặt,ngượng,xấu hổ
🥺 Cầu xin,đáng thương,năn nỉ
😢 Khóc,buồn
😭 Khóc lớn,nức nở
😱 Hét lên,sợ hãi,kinh hoàng
😖 Bực bội,khổ sở
😞 Thất vọng,chán nản
😓 Mồ hôi lạnh,vất vả
😩 Mệt mỏi,kiệt sức
😫 Rã rời,quá mệt
😤 Hậm hực,tức,giận dữ
😡 Giận dữ,tức giận,nổi điên
😠 Giận,bực
🤬 Chửi thề,điên tiết
😈 Quỷ cười,tinh quái
💀 Đầu lâu,chết,hài
💩 Phân,cục shit
🤡 Chú hề,hề
👻 Ma,bóng ma
👽 Người ngoài hành tinh,ET
🤖 Robot,máy móc,AI
`,
  },
  {
    id: "hand",
    label: "Tay & người",
    src: `
👍 Thích,đồng ý,tốt,like,ok
👎 Không thích,dislike
👌 Ok,tuyệt,hoàn hảo
✌️ Chữ V,hòa bình,chiến thắng
🤞 Chúc may mắn,bắt chéo ngón
🤟 Yêu bạn,rock
🤘 Rock,sừng
🤙 Gọi điện,chill
👈 Chỉ trái
👉 Chỉ phải
👆 Chỉ lên
👇 Chỉ xuống
☝️ Một,chỉ lên,lưu ý
✋ Giơ tay,dừng,xin chào
🖐️ Bàn tay xòe,chào
👋 Vẫy tay,chào,tạm biệt
🤚 Mu bàn tay
👏 Vỗ tay,hoan hô,khen
🙌 Giơ hai tay,hoan hô,ăn mừng
👐 Mở hai tay
🤲 Hai tay xin,cầu
🙏 Chắp tay,cảm ơn,cầu nguyện,làm ơn
🤝 Bắt tay,hợp tác,thỏa thuận
✍️ Viết,ký
💪 Cơ bắp,mạnh,tập gym,cố lên
🦾 Tay máy
🧠 Não,thông minh,suy nghĩ
👀 Đôi mắt,nhìn,xem
👁️ Mắt
👂 Tai,nghe
👃 Mũi
👄 Miệng,môi
🦷 Răng
👶 Em bé,trẻ sơ sinh
🧒 Trẻ em
👦 Bé trai
👧 Bé gái
🧑 Người,người lớn
👨 Đàn ông,nam
👩 Phụ nữ,nữ
🧓 Người già,ông bà
👴 Ông
👵 Bà
👨‍👩‍👧 Gia đình,bố mẹ con
👪 Gia đình
👮 Công an,cảnh sát
👷 Công nhân,xây dựng
🧑‍⚕️ Bác sĩ,y tế
🧑‍🏫 Giáo viên,thầy cô
🧑‍💻 Lập trình viên,máy tính,it
🧑‍🍳 Đầu bếp,nấu ăn
🧑‍🌾 Nông dân
🧑‍🎓 Sinh viên,tốt nghiệp
🕵️ Thám tử
🦸 Siêu anh hùng
🧙 Phù thủy,pháp sư
🧚 Tiên
🧜 Nàng tiên cá
🧛 Ma cà rồng
🧟 Zombie
💃 Nhảy múa,khiêu vũ
🕺 Nhảy,disco
🚶 Đi bộ
🏃 Chạy,chạy bộ
🧘 Thiền,yoga
`,
  },
  {
    id: "heart",
    label: "Tim & biểu tượng",
    src: `
❤️ Trái tim đỏ,yêu,thương
🧡 Tim cam
💛 Tim vàng
💚 Tim xanh lá
💙 Tim xanh dương
💜 Tim tím
🖤 Tim đen
🤍 Tim trắng
🤎 Tim nâu
💔 Tim vỡ,buồn,chia tay
❣️ Dấu chấm than tim
💕 Hai trái tim,yêu
💞 Tim xoay
💓 Tim đập
💗 Tim lớn dần
💖 Tim lấp lánh
💘 Mũi tên xuyên tim,cupid
💝 Tim có nơ,quà
💟 Tim trang trí
💋 Dấu môi,hôn
💯 Một trăm,điểm tối đa,tuyệt đối
💢 Giận,gân xanh
💥 Va chạm,nổ,bùm
💫 Choáng,sao quay
💦 Giọt nước,mồ hôi
💨 Gió,chạy nhanh
💤 Ngủ,zzz
✨ Lấp lánh,sao,mới,đẹp
⭐ Ngôi sao,yêu thích
🌟 Sao sáng,nổi bật
🔥 Lửa,hot,cháy,nóng
⚡ Tia chớp,điện,nhanh
✅ Dấu tích,đã xong,đúng,hoàn thành
❌ Dấu X,sai,hủy,không
❗ Chấm than,lưu ý,quan trọng
❓ Dấu hỏi,thắc mắc
⚠️ Cảnh báo,chú ý,nguy hiểm
🚫 Cấm,không được
⛔ Cấm vào
🔴 Chấm đỏ
🟢 Chấm xanh lá
🔵 Chấm xanh dương
🟡 Chấm vàng
⚪ Chấm trắng
⚫ Chấm đen
➕ Dấu cộng,thêm
➖ Dấu trừ,bớt
➡️ Mũi tên phải,tiếp theo
⬅️ Mũi tên trái,quay lại
⬆️ Mũi tên lên
⬇️ Mũi tên xuống
🔁 Lặp lại
🔄 Làm mới,đồng bộ
🔔 Chuông,thông báo
🔕 Tắt chuông
📌 Ghim,đánh dấu
📍 Vị trí,địa điểm
🎯 Mục tiêu,trúng đích,phi tiêu
🏁 Cờ đích,hoàn thành
🚩 Cờ đỏ,cảnh báo
🆕 Mới
🆓 Miễn phí,free
🔝 Top,đầu bảng
🔜 Sắp tới
`,
  },
  {
    id: "animal",
    label: "Động vật & cây",
    src: `
🐶 Chó,cún
🐱 Mèo
🐭 Chuột
🐹 Hamster
🐰 Thỏ
🦊 Cáo
🐻 Gấu
🐼 Gấu trúc,panda
🐨 Koala
🐯 Hổ,cọp
🦁 Sư tử
🐮 Bò
🐷 Heo,lợn
🐸 Ếch
🐵 Khỉ
🙈 Khỉ che mắt
🙉 Khỉ bịt tai
🙊 Khỉ bịt miệng
🐔 Gà
🐧 Chim cánh cụt
🐦 Chim
🦆 Vịt
🦅 Đại bàng
🦉 Cú
🐺 Sói
🐴 Ngựa
🦄 Kỳ lân,unicorn
🐝 Ong
🦋 Bướm
🐞 Bọ rùa
🐢 Rùa
🐍 Rắn
🐲 Rồng
🐉 Rồng
🦖 Khủng long
🐳 Cá voi
🐬 Cá heo
🐟 Cá
🐙 Bạch tuộc
🦀 Cua
🦐 Tôm
🐘 Voi
🦒 Hươu cao cổ
🐒 Khỉ
🐕 Chó
🐈 Mèo
🌸 Hoa anh đào,hoa đào,xuân
🌹 Hoa hồng,tình yêu
🌺 Hoa dâm bụt
🌻 Hoa hướng dương
🌼 Hoa cúc
🌷 Hoa tulip
🌱 Mầm cây,cây non,khởi đầu
🌲 Cây thông
🌳 Cây
🌴 Cây dừa,biển,nhiệt đới
🌵 Xương rồng
🍀 Cỏ bốn lá,may mắn
🍁 Lá phong,lá vàng,mùa thu
🍃 Lá bay,gió
🌾 Lúa,bông lúa
🌍 Trái đất,thế giới
🌙 Trăng,đêm
☀️ Mặt trời,nắng
⛅ Có mây,nắng
☁️ Mây
🌧️ Mưa
⛈️ Dông,sấm sét
❄️ Bông tuyết,lạnh
🌈 Cầu vồng
🌊 Sóng biển
`,
  },
  {
    id: "food",
    label: "Đồ ăn & uống",
    src: `
🍎 Táo đỏ
🍏 Táo xanh
🍊 Cam,quýt
🍋 Chanh
🍌 Chuối
🍉 Dưa hấu
🍇 Nho
🍓 Dâu tây
🫐 Việt quất
🍈 Dưa lưới
🍒 Anh đào,cherry
🍑 Đào
🥭 Xoài
🍍 Dứa,thơm
🥥 Dừa
🥝 Kiwi
🍅 Cà chua
🥑 Bơ
🍆 Cà tím
🥕 Cà rốt
🌽 Bắp,ngô
🌶️ Ớt,cay
🥒 Dưa leo,dưa chuột
🥬 Rau xanh,cải
🥦 Bông cải xanh
🧄 Tỏi
🧅 Hành
🍄 Nấm
🥜 Đậu phộng,lạc
🍞 Bánh mì
🥐 Bánh sừng bò
🥖 Bánh mì dài,bánh mì Việt
🧀 Phô mai
🥚 Trứng
🍳 Trứng ốp la,chiên
🥓 Thịt xông khói
🥩 Bít tết,thịt
🍗 Đùi gà,gà
🍖 Thịt nướng
🌭 Xúc xích,hot dog
🍔 Hamburger
🍟 Khoai tây chiên
🍕 Pizza
🥪 Sandwich
🌮 Taco
🌯 Bánh cuộn,burrito,wrap
🥗 Salad
🍝 Mì Ý
🍜 Phở,mì,bún,tô mì
🍲 Nồi lẩu,canh
🍛 Cơm cà ri
🍣 Sushi
🍱 Cơm hộp
🥟 Há cảo,sủi cảo
🍤 Tôm chiên
🍙 Cơm nắm
🍚 Cơm,chén cơm
🍘 Bánh gạo
🍥 Chả cá xoắn,narutomaki
🥠 Bánh may mắn
🍡 Bánh dango
🍦 Kem ốc quế
🍨 Kem
🍰 Bánh kem,bánh ngọt
🎂 Bánh sinh nhật
🧁 Bánh cupcake
🍩 Bánh donut
🍪 Bánh quy
🍫 Sô cô la
🍬 Kẹo
🍭 Kẹo mút
🍯 Mật ong
☕ Cà phê,cafe,trà nóng
🍵 Trà,trà xanh
🧋 Trà sữa
🥤 Nước ngọt,ly nước
🍺 Bia
🍻 Cụng bia,nhậu
🥂 Cụng ly,champagne,chúc mừng
🍷 Rượu vang
🥛 Sữa
💧 Nước,giọt nước
🧊 Đá
🥢 Đũa
🍴 Dao nĩa,ăn uống
`,
  },
  {
    id: "object",
    label: "Đồ vật & công việc",
    src: `
💻 Laptop,máy tính xách tay
🖥️ Máy tính để bàn,màn hình
⌨️ Bàn phím
🖱️ Chuột máy tính
📱 Điện thoại,smartphone
☎️ Điện thoại bàn
📞 Gọi điện,ống nghe
📧 Email,thư điện tử
✉️ Thư,phong bì
📨 Thư đến
📬 Hộp thư
📝 Ghi chú,ghi chép,viết
📄 Tài liệu,trang giấy
📃 Giấy cuộn
📁 Thư mục,folder
📂 Thư mục mở
🗂️ Phân loại hồ sơ
📅 Lịch,ngày
📆 Lịch xé
📊 Biểu đồ cột,báo cáo,thống kê
📈 Biểu đồ tăng,tăng trưởng,lãi
📉 Biểu đồ giảm,lỗ
📋 Bảng kẹp,danh sách,checklist
📎 Kẹp giấy,đính kèm
🔗 Liên kết,link
🔒 Khóa,bảo mật,riêng tư
🔓 Mở khóa
🔑 Chìa khóa,mật khẩu
🛠️ Công cụ,sửa chữa
🔧 Cờ lê
🔨 Búa
⚙️ Cài đặt,bánh răng
🧰 Hộp đồ nghề
💡 Bóng đèn,ý tưởng
🔦 Đèn pin
🔋 Pin
🔌 Phích cắm,điện
💰 Túi tiền,tiền
💵 Tiền đô,đô la
💴 Tiền yên
💶 Tiền euro
💳 Thẻ ngân hàng,thanh toán
🧾 Hóa đơn,biên lai
🏦 Ngân hàng
🪙 Đồng xu
💎 Kim cương,cao cấp
⏰ Đồng hồ báo thức,nhắc giờ
⏳ Đồng hồ cát,chờ
⌛ Đồng hồ cát,hết giờ
🕐 Một giờ
📷 Máy ảnh,chụp ảnh
📸 Chụp ảnh flash
🎥 Máy quay phim
🎬 Clapperboard,làm phim
🎧 Tai nghe,nghe nhạc
🎤 Micro,hát
🎵 Nốt nhạc,nhạc
🎶 Nhiều nốt nhạc
📚 Sách,học
📖 Sách mở,đọc
🎓 Mũ tốt nghiệp,học vị
✏️ Bút chì
🖊️ Bút bi
🖍️ Bút sáp
📏 Thước
✂️ Kéo,cắt
🗑️ Thùng rác,xóa
🔍 Kính lúp,tìm kiếm
🔎 Kính lúp phải
🔬 Kính hiển vi,khoa học
🩺 Ống nghe,bác sĩ
💊 Thuốc,viên thuốc
🧪 Ống nghiệm,thí nghiệm
🧹 Chổi,dọn dẹp
🧺 Giỏ đồ,giặt
🛒 Giỏ hàng,mua sắm
🛍️ Túi mua sắm
🎁 Quà tặng,hộp quà
🎈 Bóng bay
🎉 Pháo giấy,ăn mừng,chúc mừng
🎊 Quả cầu pháo giấy
🎀 Nơ
🏆 Cúp,vô địch,chiến thắng
🥇 Huy chương vàng,nhất
🥈 Huy chương bạc,nhì
🥉 Huy chương đồng,ba
🏅 Huy chương
🎮 Tay cầm chơi game
🎲 Xúc xắc,may rủi
🧩 Mảnh ghép,xếp hình
`,
  },
  {
    id: "travel",
    label: "Du lịch & địa điểm",
    src: `
🚗 Ô tô,xe hơi
🚕 Taxi
🚌 Xe buýt
🚎 Xe điện bus
🚓 Xe cảnh sát
🚑 Xe cấp cứu
🚒 Xe cứu hỏa
🚚 Xe tải
🏍️ Xe máy,mô tô
🛵 Xe tay ga,vespa
🚲 Xe đạp
🛴 Xe trượt scooter
🚆 Tàu hỏa
🚄 Tàu cao tốc
✈️ Máy bay,bay,chuyến bay
🛫 Máy bay cất cánh
🛬 Máy bay hạ cánh
🚀 Tên lửa,khởi động,ra mắt
🛸 Đĩa bay
🚢 Tàu thủy
⛵ Thuyền buồm
⚓ Neo
⛽ Trạm xăng
🚦 Đèn giao thông
🚧 Công trình
🗺️ Bản đồ
🧭 La bàn
🏠 Nhà
🏡 Nhà có vườn
🏢 Tòa nhà,văn phòng
🏬 Cửa hàng lớn,trung tâm thương mại
🏥 Bệnh viện
🏫 Trường học
🏛️ Tòa nhà cổ,cơ quan
⛪ Nhà thờ
🛕 Đền,chùa
🕌 Nhà thờ Hồi giáo
🏰 Lâu đài
🗼 Tháp
🗽 Tượng Nữ thần Tự do
🏖️ Bãi biển,nghỉ mát
🏝️ Đảo
🏔️ Núi tuyết
⛰️ Núi
🌋 Núi lửa
🏕️ Cắm trại
🌅 Bình minh,hoàng hôn
🌃 Đêm thành phố
🎡 Vòng đu quay
🎢 Tàu lượn
⛲ Đài phun nước
🧳 Hành lý,vali
🎫 Vé
🇻🇳 Cờ Việt Nam,Việt Nam
🏳️ Cờ trắng
🏴 Cờ đen
`,
  },
  {
    id: "sport",
    label: "Thể thao & lễ hội",
    src: `
⚽ Bóng đá
🏀 Bóng rổ
🏈 Bóng bầu dục
⚾ Bóng chày
🎾 Quần vợt,tennis
🏐 Bóng chuyền
🏓 Bóng bàn
🏸 Cầu lông
🥊 Găng đấm,quyền anh
🥋 Võ phục,võ thuật
⛳ Golf
🎱 Bi-a
🏊 Bơi lội
🚴 Đạp xe
🏋️ Cử tạ,gym
🤸 Thể dục dụng cụ
🧗 Leo núi
🎿 Trượt tuyết
🎣 Câu cá
🎄 Cây thông Noel,giáng sinh
🎅 Ông già Noel
🎃 Bí ngô,halloween
🧧 Lì xì,bao lì xì,tết,năm mới
🏮 Đèn lồng,tết,trung thu
🎆 Pháo hoa,năm mới
🎇 Pháo bông
🧨 Pháo,tết
🎋 Cây tanabata
🎍 Cây thông Nhật,kadomatsu
🥮 Bánh trung thu
🌕 Trăng tròn,trung thu,rằm
🪔 Đèn dầu
🕯️ Nến
🪅 Piñata
🎎 Búp bê Nhật
`,
  },
];

export const EMOJI_CATEGORIES: EmojiCategory[] = RAW.map((c) => ({ id: c.id, label: c.label, items: parse(c.src) }));

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

/** Tìm emoji theo tên hoặc từ khóa, không phân biệt dấu. Trả về tối đa `limit` mục, tên khớp trước từ khóa. */
export function searchEmoji(query: string, limit = 120): EmojiItem[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const scored: { item: EmojiItem; score: number }[] = [];
  const seen = new Set<string>();
  for (const cat of EMOJI_CATEGORIES) {
    for (const item of cat.items) {
      if (seen.has(item.char)) continue;
      const name = fold(item.name);
      const all = `${name} ${fold(item.words)}`;
      if (!words.every((w) => all.includes(w))) continue;
      seen.add(item.char);
      scored.push({ item, score: words.every((w) => name.includes(w)) ? 0 : 1 });
    }
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit).map((s) => s.item);
}
