import type { CloudModelId } from "./cloud-models";

/** Cấu hình AI Image Studio truyền từ server (cài đặt tool) xuống giao diện. KHÔNG chứa API token. */
export type StudioConfig = {
  /** nơi tải mô hình chạy trên trình duyệt (xoá nền, phóng to) */
  host: string;
  bgModel: "u2net" | "modnet";
  cloud: {
    /** Super Admin đã nhập Account ID + API token Cloudflare */
    configured: boolean;
    defaultModel: CloudModelId;
    dailyLimit: number;
  };
  /** Gemini trả phí: người dùng tự nhập key riêng */
  gemini: { enabled: boolean };
  defaultWidth: number;
  defaultHeight: number;
  maxInputMb: number;
  maxInputMp: number;
  maxOutputSide: number;
  galleryLimit: number;
};

export type Quota = { used: number; limit: number };
export type StudioProps = { userId: string; config: StudioConfig };
/** Thông tin theo người dùng cho các trang tạo / sửa ảnh */
export type CloudUserProps = { quota: Quota | null; isAdmin: boolean; hasGeminiKey: boolean };
