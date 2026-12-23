/** Lời chúc soạn sẵn. "{ten}" là cách gọi người nhận, "{nam}" là tên năm âm lịch sắp tới. */

export const OCCASIONS = [
  { id: "sinh-nhat", label: "Sinh nhật" },
  { id: "cuoi", label: "Đám cưới" },
  { id: "tan-gia", label: "Tân gia" },
  { id: "tet", label: "Tết" },
] as const;

export const AUDIENCES = [
  { id: "ban", label: "Bạn bè", call: "bạn" },
  { id: "nguoi-yeu", label: "Người yêu, vợ chồng", call: "người thương" },
  { id: "gia-dinh", label: "Ông bà, bố mẹ", call: "bố mẹ" },
  { id: "cong-viec", label: "Sếp, đồng nghiệp", call: "anh/chị" },
] as const;

export type Occasion = (typeof OCCASIONS)[number]["id"];
export type Audience = (typeof AUDIENCES)[number]["id"];

export const WISHES: Record<Occasion, Record<Audience, string[]>> = {
  "sinh-nhat": {
    ban: [
      "Chúc mừng sinh nhật {ten}! Thêm một tuổi thêm nhiều niềm vui, tiền vào đều đều và cười nhiều hơn năm ngoái.",
      "Sinh nhật vui vẻ nhé {ten}! Mong những điều bạn đang chờ sẽ đến trong tuổi mới.",
      "Chúc {ten} tuổi mới ăn ngon, ngủ kỹ, làm đâu thắng đó. Nhớ khao đấy!",
      "Happy birthday {ten}! Già thêm một tuổi nhưng vẫn phải vui như hồi mới quen nha.",
    ],
    "nguoi-yeu": [
      "Chúc mừng sinh nhật {ten}. Cảm ơn vì đã đến và làm những ngày bình thường trở nên đáng nhớ.",
      "{ten} ơi, tuổi mới cứ bình an và vui vẻ, còn lại để mình lo cùng.",
      "Mong {ten} luôn khỏe, luôn cười. Sinh nhật năm nào cũng muốn được ở bên nhau.",
    ],
    "gia-dinh": [
      "Con chúc {ten} sinh nhật vui vẻ, luôn mạnh khỏe và sống thật lâu bên con cháu.",
      "Nhân ngày sinh nhật, con cảm ơn {ten} vì tất cả. Chúc {ten} ăn ngon, ngủ yên, ngày nào cũng vui.",
      "Chúc {ten} tuổi mới nhiều sức khỏe, ít lo nghĩ. Con thương {ten} nhiều.",
    ],
    "cong-viec": [
      "Chúc mừng sinh nhật {ten}! Chúc {ten} tuổi mới dồi dào sức khỏe, công việc hanh thông, gia đình hạnh phúc.",
      "Nhân ngày sinh nhật, em chúc {ten} thêm nhiều thành công và niềm vui. Cảm ơn {ten} đã luôn hỗ trợ em.",
      "Sinh nhật vui vẻ, {ten}! Chúc mọi dự án đều về đích đúng hạn.",
    ],
  },
  cuoi: {
    ban: [
      "Chúc mừng {ten}! Chúc hai người trăm năm hạnh phúc, giận nhau không quá một bữa cơm.",
      "Cuối cùng {ten} cũng về chung một nhà. Chúc tổ ấm mới luôn đầy tiếng cười, sớm có tin vui.",
      "Chúc {ten} và người ấy đầu bạc răng long, cùng nhau đi hết mọi nơi muốn đến.",
    ],
    "nguoi-yeu": [
      "{ten} à, mừng ngày cưới của chúng mình. Vẫn chọn nhau như ngày đầu, và cả những ngày sau.",
      "Kỷ niệm ngày cưới, cảm ơn {ten} đã cùng đi qua vui buồn. Mình còn nhiều năm phía trước lắm.",
      "Mỗi năm thêm một lần cảm ơn {ten} vì đã đồng ý. Chúc nhà mình luôn ấm.",
    ],
    "gia-dinh": [
      "Con chúc {ten} kỷ niệm ngày cưới thật vui, mãi bên nhau khỏe mạnh và thuận hòa.",
      "Mừng ngày cưới của {ten}. Cảm ơn {ten} đã cho chúng con một gia đình để về.",
    ],
    "cong-viec": [
      "Chúc mừng hạnh phúc {ten}! Chúc hai anh chị trăm năm hòa hợp, gia đình ấm êm.",
      "Nhân ngày vui của {ten}, xin chúc đôi uyên ương hạnh phúc dài lâu, sự nghiệp thăng tiến.",
      "Chúc {ten} tân hôn vui vẻ, sắt cầm hòa hợp, sớm đón quý tử.",
    ],
  },
  "tan-gia": {
    ban: [
      "Chúc mừng {ten} lên nhà mới! Nhà rộng cửa thoáng, tài lộc vào đầy, bạn bè ghé luôn được ăn ngon.",
      "Tân gia vui vẻ nhé {ten}. Chúc tổ mới lúc nào cũng ấm và đầy tiếng cười.",
      "Mừng {ten} có nhà mới. Chúc ở là vui, làm là phát.",
    ],
    "nguoi-yeu": [
      "Mừng nhà mới của chúng mình, {ten} nhé. Ở đâu có nhau, ở đó là nhà.",
      "{ten} ơi, mình có nhà rồi. Chúc những bữa cơm trong căn bếp này lúc nào cũng đủ hai người.",
    ],
    "gia-dinh": [
      "Con mừng {ten} có nhà mới. Chúc {ten} ở bình an, mạnh khỏe, con cháu sum vầy.",
      "Chúc mừng tân gia {ten}! Chúc nhà mới đón nhiều phúc lộc, ấm cúng quanh năm.",
    ],
    "cong-viec": [
      "Chúc mừng tân gia {ten}! Chúc gia đình an khang thịnh vượng, vạn sự như ý.",
      "Mừng {ten} về nhà mới. Kính chúc an cư lạc nghiệp, tài lộc dồi dào.",
      "Chúc gia đình {ten} trong ngôi nhà mới luôn hạnh phúc, công việc ngày càng phát đạt.",
    ],
  },
  tet: {
    ban: [
      "Chúc mừng năm mới {ten}! Năm {nam} tiền đầy túi, sức đầy người, chuyện vui đầy nhà.",
      "Năm {nam} chúc {ten} làm ít lãi nhiều, đi đâu cũng gặp người tử tế.",
      "Tết vui nhé {ten}! Mong năm mới mọi dự định đều thành, hẹn gặp nhau nhiều hơn.",
    ],
    "nguoi-yeu": [
      "Năm mới {nam}, chúc {ten} bình an và vui vẻ. Năm nay mình lại cùng nhau cố gắng nhé.",
      "Giao thừa này chỉ mong {ten} khỏe mạnh, còn chuyện hạnh phúc để mình góp một tay.",
    ],
    "gia-dinh": [
      "Năm mới, con kính chúc {ten} sức khỏe dồi dào, sống lâu trăm tuổi, vui vầy cùng con cháu.",
      "Xuân {nam}, con chúc {ten} an khang, ăn ngon ngủ yên, cả nhà thuận hòa.",
      "Chúc {ten} năm mới nhiều niềm vui. Con cái ở đâu cũng mong được về nhà với {ten}.",
    ],
    "cong-viec": [
      "Nhân dịp năm mới {nam}, kính chúc {ten} và gia đình sức khỏe, an khang thịnh vượng.",
      "Chúc {ten} năm mới công việc hanh thông, vạn sự như ý, gặt hái nhiều thành công.",
      "Kính chúc {ten} một năm {nam} phát tài phát lộc, tiếp tục dẫn dắt tập thể tiến xa.",
    ],
  },
};

const CAN = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];
const CHI = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];

/** Năm của cái Tết sắp tới: từ tháng 3 trở đi là Tết năm sau; tháng 1, 2 là Tết năm nay. */
export function tetName(today: Date) {
  const year = today.getUTCFullYear() + (today.getUTCMonth() >= 2 ? 1 : 0);
  return `${CAN[(year + 6) % 10]} ${CHI[(year + 8) % 12]}`;
}

/** Điền cách gọi và tên năm, viết hoa đầu câu. */
export function fillWish(template: string, call: string, year: string) {
  const text = template.replaceAll("{ten}", call).replaceAll("{nam}", year);
  return text.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase("vi"));
}
