import { CALCULATORS } from "@/modules/calculators/catalog";
import "server-only";
import { getBillingSettings, signupOpen } from "@/core/billing";
import { TOOLS } from "@/core/tools/registry";

export const siteUrl = () => (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Sự thật duy nhất AI được dùng khi viết: lấy trực tiếp từ hệ thống đang chạy, nên giá và tính năng không bị bịa. */
export async function productFacts(): Promise<{ text: string; prices: number[] }> {
  const open = signupOpen(await getBillingSettings());
  const base = siteUrl();
  const lines = [
    `Sản phẩm: IT Tool Hub, địa chỉ ${base}. Là ứng dụng web (cài được lên điện thoại như app) gộp nhiều công cụ, dùng một tài khoản.`,
    "Giá: MIỄN PHÍ toàn bộ, không có gói trả phí, không có dùng thử. Không được nêu bất kỳ mức giá nào của Hub.",
    open ? `Đăng ký miễn phí tại ${base}/register. Ai muốn ủng hộ tự nguyện thì vào ${base}/donate.` : "Hiện CHƯA mở đăng ký công khai: không được mời người đọc đăng ký.",
    "",
    "CÁC CÔNG CỤ (chỉ mô tả đúng những gì ghi ở đây):",
    ...TOOLS.map((t) => `- ${t.name}: ${t.description}`),
    "",
    `Dùng ngay không cần đăng ký tại ${base}/tinh: ${CALCULATORS.map((c) => c.title.toLowerCase()).join(", ")}.`,
  ];
  return { text: lines.join("\n"), prices: [] };
}
