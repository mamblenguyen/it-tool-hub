import "server-only";
import { configBool, configNumber, configString, getToolConfig } from "@/core/tool-settings";
import { getCloudSettings, getQuota } from "./cloud";
import { hasGeminiKey } from "./gemini";
import { normalizeHost } from "./lib/models";
import type { Quota, StudioConfig } from "./lib/types";

/** Cài đặt tool (Super Admin nhập ở /admin/tool-settings) → cấu hình an toàn cho giao diện (không có API token). */
export async function getStudioConfig(): Promise<StudioConfig> {
  const [c, cloud] = await Promise.all([getToolConfig("ai-image-studio"), getCloudSettings()]);
  const size = configString(c, "AI_STUDIO_DEFAULT_SIZE").match(/^(\d+)x(\d+)$/);
  return {
    host: normalizeHost(configString(c, "AI_STUDIO_MODEL_HOST") || "https://huggingface.co"),
    bgModel: configString(c, "AI_STUDIO_BG_MODEL") === "modnet" ? "modnet" : "u2net",
    cloud: { configured: !!cloud.credentials, defaultModel: cloud.defaultModel.id, dailyLimit: cloud.dailyLimit },
    gemini: { enabled: configBool(c, "AI_STUDIO_GEMINI_ENABLED") },
    defaultWidth: size ? Number(size[1]) : 1024,
    defaultHeight: size ? Number(size[2]) : 1024,
    maxInputMb: configNumber(c, "AI_STUDIO_MAX_INPUT_MB") || 25,
    maxInputMp: configNumber(c, "AI_STUDIO_MAX_INPUT_MP") || 16,
    maxOutputSide: configNumber(c, "AI_STUDIO_MAX_OUTPUT_SIDE") || 4096,
    galleryLimit: configNumber(c, "AI_STUDIO_GALLERY_LIMIT") || 300,
  };
}

/** Thông tin theo người dùng cho trang tạo / sửa ảnh: hạn mức FLUX hôm nay, đã nhập key Gemini chưa. */
export async function getCloudUserProps(user: { id: string; systemRole: string }, config: StudioConfig) {
  const [quota, gemini] = await Promise.all([config.cloud.configured ? getUserQuota(user.id, config) : null, config.gemini.enabled ? hasGeminiKey(user.id) : false]);
  return { quota, isAdmin: user.systemRole === "SUPER_ADMIN", hasGeminiKey: gemini };
}

/** Số ảnh đã dùng hôm nay của người dùng. */
export async function getUserQuota(userId: string, config: StudioConfig): Promise<Quota> {
  const q = await getQuota(userId, config.cloud.dailyLimit);
  return { used: q.used, limit: q.limit };
}
