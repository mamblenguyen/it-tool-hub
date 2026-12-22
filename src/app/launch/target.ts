/** Trang đầu tiên khi mở app đã cài: điện thoại / máy tính bảng vào lưới icon, máy tính vào "Hôm nay". */
export const launchTarget = (userAgent: string) => (/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ? "/tools" : "/today");
