// Nhận biết yêu cầu viết / sửa chữ cụ thể trong ảnh (vd. "đổi chữ Trà Vinh thành Vĩnh Long") để gợi ý cách viết prompt
// phù hợp cho FLUX.2, hoặc dùng công cụ Sửa chữ trên ảnh khi cần chính xác từng pixel.

const TEXT_EDIT = [
  /(đổi|sửa|thay|viết|ghi|thêm|xoá|xóa|chèn|in)\s+(lại\s+)?(chữ|dòng chữ|chữ viết|tiêu đề|văn bản|text|logo|tên|số điện thoại|slogan)/i,
  // "chuyển từ chữ A sang B", "thay đổi dòng chữ…", "đổi tên tỉnh trên banner…"
  /(đổi|sửa|thay|chuyển|viết|ghi|thêm|xoá|xóa|chèn)\s.{0,25}?(chữ|tiêu đề|văn bản|slogan|tên)/i,
  /(chữ|tiêu đề|tên)\s.{1,40}?\s(thành|sang)\s/i,
  /(chữ|dòng chữ|tiêu đề)\s+["“'].+["”']/i,
  /\b(change|replace|edit|rewrite|write|add|remove|fix)\s+(the\s+)?(text|words?|title|letters?|caption|headline|slogan|logo text)\b/i,
  /\b(text|title|caption|sign|poster|banner|label|board)\s+(that\s+)?(says|reads|saying)\b/i,
  /\bwith\s+(the\s+)?(text|words?|caption)\s+["“']/i,
];

/** Người dùng đang muốn AI viết / sửa chữ cụ thể trong ảnh (để gợi ý cách ghi chữ trong ngoặc kép / công cụ Sửa chữ). */
export function looksLikeTextEdit(text: string): boolean {
  return TEXT_EDIT.some((re) => re.test(text));
}
