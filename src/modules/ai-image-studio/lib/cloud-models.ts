// Mô hình tạo / sửa ảnh qua API bên ngoài. Hai nhà cung cấp:
// - Cloudflare Workers AI (FLUX): MIỄN PHÍ theo gói Free 10 000 "neurons"/ngày của Hub (token do Super Admin nhập); vượt hạn mức
//   thì yêu cầu bị từ chối, không tự tính tiền. Giá neurons theo bảng giá Cloudflare (11/2026).
// - Google Gemini (Nano Banana): TRẢ PHÍ — gói Free của Google có hạn mức tạo ảnh = 0 (đã kiểm tra 15/11/2026). Mỗi người tự nhập
//   API key của chính mình (đã bật thanh toán); Google tính tiền vào tài khoản của key đó.

export type CloudProvider = "cloudflare" | "gemini";
export type CloudModelId = "flux-2-klein-4b" | "flux-2-klein-9b" | "flux-1-schnell" | "gemini-3.1-flash-lite-image" | "gemini-3.1-flash-image" | "gemini-3-pro-image";

export type CloudModel = {
  id: CloudModelId;
  provider: CloudProvider;
  /** id model phía nhà cung cấp */
  cf: string;
  name: string;
  /** sửa ảnh theo ảnh tham chiếu */
  edit: boolean;
  /** số ảnh tham chiếu tối đa */
  maxRefs: number;
  /** cạnh dài tối đa của ảnh tham chiếu gửi đi (px) */
  refSize: number;
  /** đổi được kích thước / tỉ lệ ảnh ra */
  sizes: boolean;
  /** nhận seed (tạo lại ảnh gần giống) */
  seed: boolean;
  /** kiểu gọi API */
  api: "multipart" | "json" | "gemini";
  license: string;
  description: string;
};

export const CLOUD_MODELS: readonly CloudModel[] = [
  {
    id: "flux-2-klein-4b",
    provider: "cloudflare",
    cf: "@cf/black-forest-labs/flux-2-klein-4b",
    name: "FLUX.2 klein 4B",
    edit: true,
    maxRefs: 4,
    refSize: 512,
    sizes: true,
    seed: true,
    api: "multipart",
    license: "Black Forest Labs (qua Cloudflare)",
    description: "Tạo và sửa ảnh trong một mô hình, bám sát mô tả, viết chữ khá tốt. Cân bằng giữa chất lượng và số ảnh mỗi ngày.",
  },
  {
    id: "flux-2-klein-9b",
    provider: "cloudflare",
    cf: "@cf/black-forest-labs/flux-2-klein-9b",
    name: "FLUX.2 klein 9B",
    edit: true,
    maxRefs: 4,
    refSize: 512,
    sizes: true,
    seed: true,
    api: "multipart",
    license: "Black Forest Labs (qua Cloudflare)",
    description: "Chất lượng và độ chính xác cao nhất trong nhóm miễn phí, nhưng tốn hạn mức: chỉ khoảng 7 ảnh 1024 px mỗi ngày cho cả Hub.",
  },
  {
    id: "flux-1-schnell",
    provider: "cloudflare",
    cf: "@cf/black-forest-labs/flux-1-schnell",
    name: "FLUX.1 schnell",
    edit: false,
    maxRefs: 0,
    refSize: 512,
    sizes: false,
    seed: false,
    api: "json",
    license: "Apache-2.0",
    description: "Nhanh và tiết kiệm nhất (nhiều ảnh nhất mỗi ngày). Chỉ tạo ảnh mới 1024×1024, không sửa ảnh.",
  },
  {
    id: "gemini-3.1-flash-lite-image",
    provider: "gemini",
    cf: "gemini-3.1-flash-lite-image",
    name: "Gemini 3.1 Flash Lite Image (Nano Banana 2 Lite)",
    edit: true,
    maxRefs: 3,
    refSize: 1024,
    sizes: true,
    seed: false,
    api: "gemini",
    license: "Điều khoản Gemini API của Google",
    description: "Nhanh và rẻ nhất trong nhóm Gemini, phù hợp tạo nhiều ảnh và chỉnh sửa đơn giản.",
  },
  {
    id: "gemini-3.1-flash-image",
    provider: "gemini",
    cf: "gemini-3.1-flash-image",
    name: "Gemini 3.1 Flash Image (Nano Banana 2)",
    edit: true,
    maxRefs: 3,
    refSize: 1024,
    sizes: true,
    seed: false,
    api: "gemini",
    license: "Điều khoản Gemini API của Google",
    description: "Hiểu tiếng Việt, biết nhiều nhân vật / địa danh, viết chữ có dấu tốt và sửa ảnh giữ chi tiết. Cân bằng chất lượng, tốc độ và chi phí.",
  },
  {
    id: "gemini-3-pro-image",
    provider: "gemini",
    cf: "gemini-3-pro-image",
    name: "Gemini 3 Pro Image (Nano Banana Pro)",
    edit: true,
    maxRefs: 3,
    refSize: 1024,
    sizes: true,
    seed: false,
    api: "gemini",
    license: "Điều khoản Gemini API của Google",
    description: "Chính xác nhất (bố cục phức tạp, chữ trong ảnh, banner). Giá cao nhất và chậm hơn.",
  },
];

export const cloudModel = (id: string) => CLOUD_MODELS.find((m) => m.id === id);
export const DEFAULT_CLOUD_MODEL: CloudModelId = "flux-2-klein-4b";
export const PROVIDER_LABEL: Record<CloudProvider, string> = { cloudflare: "Miễn phí — FLUX (Cloudflare, hạn mức chung của Hub)", gemini: "TRẢ PHÍ — Google Gemini (dùng API key của bạn)" };
export const GEMINI_PRICING_URL = "https://ai.google.dev/gemini-api/docs/pricing";
export const GEMINI_KEY_URL = "https://aistudio.google.com/apikey";

/** Kích thước ảnh ra (bội số 16, ≤ ~1 MP để tiết kiệm hạn mức) */
export const CLOUD_SIZES: readonly { value: string; label: string; width: number; height: number }[] = [
  { value: "1024x1024", label: "1024 × 1024 · vuông", width: 1024, height: 1024 },
  { value: "768x1024", label: "768 × 1024 · dọc 3:4", width: 768, height: 1024 },
  { value: "1024x768", label: "1024 × 768 · ngang 4:3", width: 1024, height: 768 },
  { value: "576x1024", label: "576 × 1024 · dọc 9:16", width: 576, height: 1024 },
  { value: "1024x576", label: "1024 × 576 · ngang 16:9", width: 1024, height: 576 },
  { value: "512x512", label: "512 × 512 · nhỏ, tiết kiệm", width: 512, height: 512 },
];

const ASPECTS: readonly [string, number][] = [["1:1", 1], ["3:4", 3 / 4], ["4:3", 4 / 3], ["9:16", 9 / 16], ["16:9", 16 / 9], ["2:3", 2 / 3], ["3:2", 3 / 2]];
/** Tỉ lệ khung hình Gemini hỗ trợ gần nhất với width × height. */
export function nearestAspect(width: number, height: number): string {
  const r = width / height;
  return ASPECTS.reduce((best, a) => (Math.abs(Math.log(a[1] / r)) < Math.abs(Math.log(best[1] / r)) ? a : best))[0];
}

const tiles = (w: number, h: number) => Math.ceil(w / 512) * Math.ceil(h / 512);

/** Ước lượng neurons Cloudflare cho một ảnh (để hiện "≈ N ảnh/ngày"); giá theo bảng giá Cloudflare 11/2026. Gemini: 0 (trả tiền riêng). */
export function estimateNeurons(id: CloudModelId, width: number, height: number, refs = 0, steps = 4): number {
  if (cloudModel(id)?.provider !== "cloudflare") return 0;
  if (id === "flux-1-schnell") return 4.8 * 4 + 9.6 * steps; // ảnh 1024² = 4 tile
  if (id === "flux-2-klein-4b") return 26.05 * tiles(width, height) + 5.37 * refs;
  const mp = (width * height) / 1_048_576;
  return 1363.64 + Math.max(0, mp - 1) * 181.82 + refs * 0.25 * 181.82;
}

export const FREE_NEURONS_PER_DAY = 10_000;
/** Số ảnh / ngày miễn phí (chỉ có nghĩa với mô hình Cloudflare). */
export const imagesPerDay = (id: CloudModelId, width: number, height: number, refs = 0) => Math.max(1, Math.floor(FREE_NEURONS_PER_DAY / (estimateNeurons(id, width, height, refs) || FREE_NEURONS_PER_DAY)));

/** Kích thước ảnh ra cho Sửa ảnh: giữ tỉ lệ ảnh gốc, cạnh dài 1024, bội số 16. */
export function editOutputSize(width: number, height: number, long = 1024) {
  const k = long / Math.max(width, height);
  const r16 = (v: number) => Math.max(256, Math.round((v * k) / 16) * 16);
  return { width: r16(width), height: r16(height) };
}
