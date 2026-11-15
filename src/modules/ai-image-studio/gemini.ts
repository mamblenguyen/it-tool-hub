import "server-only";
// Google Gemini (Nano Banana) — TRẢ PHÍ, dùng API key RIÊNG của từng người dùng.
// Key lưu trong UserToolData (khoá "gemini-key": không nằm trong USER_DATA_KEYS nên client không đọc / ghi được qua action chung),
// chỉ dùng ở server, không bao giờ gửi lại xuống trình duyệt (giao diện chỉ biết "đã có key hay chưa").
import { AppError } from "@/core/errors";
import { db } from "@/core/db";
import { nearestAspect, type CloudModel } from "./lib/cloud-models";

const TOOL = "ai-image-studio";
const KEY = "gemini-key";
const BASE = "https://generativelanguage.googleapis.com/v1beta";
const where = (userId: string) => ({ userId_tool_key: { userId, tool: TOOL, key: KEY } });

export async function getGeminiKey(userId: string): Promise<string | null> {
  const row = await db.userToolData.findUnique({ where: where(userId), select: { data: true } }).catch(() => null);
  const key = (row?.data as { key?: unknown } | null)?.key;
  return typeof key === "string" && key ? key : null;
}

export const hasGeminiKey = async (userId: string) => !!(await getGeminiKey(userId));

export async function setGeminiKey(userId: string, key: string) {
  await db.userToolData.upsert({ where: where(userId), create: { userId, tool: TOOL, key: KEY, data: { key } }, update: { data: { key } } });
}

export async function deleteGeminiKey(userId: string) {
  await db.userToolData.deleteMany({ where: { userId, tool: TOOL, key: KEY } });
}

/** Key có được Google chấp nhận không (gọi danh sách mô hình — miễn phí). Ném AppError tiếng Việt nếu không. */
export async function verifyGeminiKey(key: string) {
  let res: Response;
  try {
    res = await fetch(`${BASE}/models?pageSize=1`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
  } catch {
    throw new AppError("INTERNAL", "Không kết nối được Google để kiểm tra key. Thử lại sau.");
  }
  if (!res.ok) throw new AppError("VALIDATION", "Google không chấp nhận API key này. Kiểm tra lại key ở aistudio.google.com.");
}

export type GeminiRequest = { model: CloudModel; prompt: string; width: number; height: number; images: Blob[] };
type Part = { text?: string; inlineData?: { mimeType: string; data: string } };
type GeminiResponse = { candidates?: { content?: { parts?: Part[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string }; error?: { code?: number; message?: string; status?: string } };

/** Tạo / sửa ảnh. Trả về ảnh (bytes + mime). Lỗi → AppError với thông báo tiếng Việt (không chứa key). */
export async function runGemini(key: string, req: GeminiRequest): Promise<{ bytes: Uint8Array; mime: string }> {
  const parts: object[] = [{ text: req.prompt }];
  for (const img of req.images) parts.push({ inlineData: { mimeType: img.type || "image/jpeg", data: Buffer.from(await img.arrayBuffer()).toString("base64") } });
  const call = async (withAspect: boolean) => {
    const generationConfig = { responseModalities: ["TEXT", "IMAGE"], ...(withAspect ? { imageConfig: { aspectRatio: nearestAspect(req.width, req.height) } } : {}) };
    try {
      return await fetch(`${BASE}/models/${req.model.cf}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts }], generationConfig }),
        signal: AbortSignal.timeout(55_000),
        cache: "no-store",
      });
    } catch (e) {
      throw new AppError("INTERNAL", e instanceof Error && e.name === "TimeoutError" ? "Gemini phản hồi quá lâu (> 55 giây). Thử lại." : "Không kết nối được Google Gemini.");
    }
  };
  let res = await call(true);
  let body = (await res.json().catch(() => ({}))) as GeminiResponse;
  // mô hình không nhận cấu hình tỉ lệ khung hình → gọi lại không kèm (tỉ lệ theo mặc định của mô hình)
  if (res.status === 400 && /imageConfig|aspectRatio|image_config|aspect_ratio|Unknown name/i.test(body.error?.message ?? "")) {
    res = await call(false);
    body = (await res.json().catch(() => ({}))) as GeminiResponse;
  }
  if (!res.ok) {
    const message = (body.error?.message ?? "").split(key).join("<key>");
    console.error("Gemini error", res.status, message.slice(0, 300));
    throw new AppError(res.status === 429 ? "RATE_LIMITED" : res.status === 401 || res.status === 403 ? "FORBIDDEN" : "VALIDATION", friendly(res.status, message));
  }
  const candidate = body.candidates?.[0];
  const image = candidate?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (image) return { bytes: Uint8Array.from(Buffer.from(image.data, "base64")), mime: image.mimeType || "image/png" };
  const reason = body.promptFeedback?.blockReason ?? candidate?.finishReason ?? "";
  if (/SAFETY|PROHIBITED|BLOCK|IMAGE_OTHER|RECITATION/i.test(reason)) throw new AppError("VALIDATION", `Gemini từ chối tạo ảnh này vì chính sách nội dung (${reason}). Hãy đổi cách mô tả.`);
  const text = candidate?.content?.parts?.find((p) => p.text)?.text;
  throw new AppError("VALIDATION", `Gemini không trả về ảnh${text ? `: ${text.slice(0, 200)}` : reason ? ` (${reason})` : ""}. Hãy mô tả rõ là muốn tạo / sửa ảnh.`);
}

function friendly(status: number, message: string) {
  if (status === 429 && /free.?tier|limit: 0/i.test(message)) return "Key Gemini của bạn đang ở gói Free: Google không cho tạo ảnh ở gói này (hạn mức = 0). Bật thanh toán cho project của key ở aistudio.google.com, hoặc chọn mô hình FLUX miễn phí.";
  if (status === 429) return "Key Gemini của bạn đã chạm giới hạn tốc độ / hạn mức của Google. Chờ một lát rồi thử lại.";
  if (status === 401 || status === 403 || /API key not valid|API_KEY_INVALID|permission/i.test(message)) return "Google từ chối API key Gemini của bạn (sai, đã xoá hoặc bị giới hạn). Nhập lại key.";
  if (status === 404) return "Google không tìm thấy mô hình Gemini này (có thể đã đổi tên). Chọn mô hình Gemini khác.";
  return `Gemini báo lỗi: ${message.slice(0, 220)}`;
}
