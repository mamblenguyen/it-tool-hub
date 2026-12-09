import "server-only";
import { db } from "@/core/db";
import { getBillingSettings, signupOpen } from "@/core/billing";
import { formatVnd } from "@/core/billing-model";
import { getTool, TOOLS } from "@/core/tools/registry";

export const siteUrl = () => (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Sự thật duy nhất AI được dùng khi viết: lấy trực tiếp từ hệ thống đang chạy, nên giá và tính năng không bị bịa. */
export async function productFacts(): Promise<{ text: string; prices: number[] }> {
  const [plans, settings] = await Promise.all([db.plan.findMany({ where: { active: true }, orderBy: { position: "asc" } }), getBillingSettings()]);
  const trial = Number(settings.TRIAL_DAYS) || 0;
  const base = siteUrl();
  const sold = new Set(plans.flatMap((p) => p.tools));
  const lines = [
    `Sản phẩm: IT Tool Hub, địa chỉ ${base}. Là ứng dụng web (cài được lên điện thoại như app) gộp nhiều công cụ, dùng một tài khoản.`,
    signupOpen(settings)
      ? `Đang mở đăng ký tại ${base}/pricing.${trial ? ` Gói trả phí được dùng thử ${trial} ngày.` : ""} Thanh toán bằng chuyển khoản.`
      : "Hiện CHƯA mở đăng ký công khai: không được mời người đọc đăng ký hay mua ngay.",
    "",
    "CÁC GÓI (giá chính xác, không được đổi, không được tự đặt thêm khuyến mãi):",
    ...plans.map((p) => {
      const price = p.isFree ? "miễn phí" : [p.priceMonthly ? `${formatVnd(p.priceMonthly)}/tháng` : "", p.priceYearly ? `${formatVnd(p.priceYearly)}/năm` : ""].filter(Boolean).join(" hoặc ");
      return `- ${p.name}: ${price}; tối đa ${p.maxMembers} tài khoản; gồm ${p.tools.map((k) => getTool(k)?.name ?? k).join(", ")}.`;
    }),
    "",
    "CÁC CÔNG CỤ (chỉ mô tả đúng những gì ghi ở đây):",
    ...TOOLS.filter((t) => sold.size === 0 || sold.has(t.key)).map((t) => `- ${t.name}: ${t.description}`),
    "",
    `Dùng ngay không cần đăng ký: tính lương thực nhận (${base}/tinh/luong), tính lãi vay (${base}/tinh/lai-vay), tính tiền điện (${base}/tinh/tien-dien).`,
  ];
  return { text: lines.join("\n"), prices: plans.flatMap((p) => [p.priceMonthly, p.priceYearly]).filter((n) => n > 0) };
}
