import "server-only";
// Gọi Cloudflare Workers AI (REST) để tạo / sửa ảnh. API token chỉ ở server (Cài đặt tool, dạng bí mật) — không bao giờ gửi xuống trình duyệt.
// Hạn mức: mỗi người N ảnh / ngày (do Super Admin đặt) để không ai dùng hết 10 000 neurons miễn phí của cả Hub.
import { AppError } from "@/core/errors";
import { db } from "@/core/db";
import { configNumber, configString, getToolConfig } from "@/core/tool-settings";
import { cloudModel, DEFAULT_CLOUD_MODEL, type CloudModel } from "./lib/cloud-models";

export type CloudCredentials = { accountId: string; token: string };

export async function getCloudSettings() {
  const c = await getToolConfig("ai-image-studio");
  const accountId = configString(c, "AI_STUDIO_CF_ACCOUNT_ID").trim();
  const token = configString(c, "AI_STUDIO_CF_API_TOKEN").trim();
  const chosen = cloudModel(configString(c, "AI_STUDIO_CLOUD_MODEL"));
  const model = chosen?.provider === "cloudflare" ? chosen : cloudModel(DEFAULT_CLOUD_MODEL)!;
  return {
    credentials: /^[0-9a-f]{32}$/i.test(accountId) && token.length >= 20 ? ({ accountId, token } satisfies CloudCredentials) : null,
    defaultModel: model,
    dailyLimit: configNumber(c, "AI_STUDIO_DAILY_LIMIT") || 20,
  };
}

// ---------- hạn mức mỗi người mỗi ngày (bảng UserToolData, khoá "quota" — client không ghi được khoá này) ----------

const today = () => new Date().toISOString().slice(0, 10); // ngày theo UTC, trùng chu kỳ reset của Cloudflare

export async function getQuota(userId: string, limit: number) {
  const row = await db.userToolData.findUnique({ where: { userId_tool_key: { userId, tool: "ai-image-studio", key: "quota" } }, select: { data: true } }).catch(() => null);
  const data = (row?.data ?? {}) as { day?: string; used?: number };
  const used = data.day === today() ? Number(data.used) || 0 : 0;
  return { used, limit, left: Math.max(0, limit - used) };
}

export async function addQuota(userId: string, n: number) {
  const day = today();
  await db.$transaction(async (tx) => {
    const row = await tx.userToolData.findUnique({ where: { userId_tool_key: { userId, tool: "ai-image-studio", key: "quota" } }, select: { data: true } });
    const data = (row?.data ?? {}) as { day?: string; used?: number };
    const used = (data.day === day ? Number(data.used) || 0 : 0) + n;
    await tx.userToolData.upsert({
      where: { userId_tool_key: { userId, tool: "ai-image-studio", key: "quota" } },
      create: { userId, tool: "ai-image-studio", key: "quota", data: { day, used } },
      update: { data: { day, used } },
    });
  });
}

// ---------- gọi Cloudflare ----------

export type CloudRequest = { model: CloudModel; prompt: string; width: number; height: number; seed: number; steps?: number; images: Blob[] };

/** Trả về ảnh (bytes + mime). Lỗi → AppError với thông báo tiếng Việt dễ hiểu. */
export async function runCloud(cred: CloudCredentials, req: CloudRequest): Promise<{ bytes: Uint8Array; mime: string }> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${cred.accountId}/ai/run/${req.model.cf}`;
  let init: RequestInit;
  if (req.model.api === "json") {
    // schema của FLUX.1 schnell trên Workers AI chỉ nhận prompt + steps (gửi seed → "Additional properties not allowed")
    init = { method: "POST", headers: { Authorization: `Bearer ${cred.token}`, "Content-Type": "application/json" }, body: JSON.stringify({ prompt: req.prompt, steps: req.steps ?? 4 }) };
  } else {
    const form = new FormData();
    form.append("prompt", req.prompt);
    form.append("width", String(req.width));
    form.append("height", String(req.height));
    form.append("seed", String(req.seed));
    req.images.forEach((img, i) => form.append(`input_image_${i}`, img, `input_${i}.${img.type === "image/png" ? "png" : "jpg"}`));
    init = { method: "POST", headers: { Authorization: `Bearer ${cred.token}` }, body: form };
  }
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(55_000), cache: "no-store" });
  } catch (e) {
    throw new AppError("INTERNAL", e instanceof Error && e.name === "TimeoutError" ? "Cloudflare phản hồi quá lâu (> 55 giây). Thử lại hoặc chọn ảnh nhỏ hơn." : "Không kết nối được Cloudflare Workers AI.");
  }
  const type = res.headers.get("content-type") ?? "";
  if (res.ok && type.startsWith("image/")) return { bytes: new Uint8Array(await res.arrayBuffer()), mime: type.split(";")[0] };
  const text = await res.text();
  let body: { success?: boolean; result?: { image?: string }; errors?: { code?: number; message?: string }[] } = {};
  try {
    body = JSON.parse(text);
  } catch {
    // không phải JSON
  }
  if (res.ok && body.result?.image) {
    const bytes = Uint8Array.from(Buffer.from(body.result.image, "base64"));
    return { bytes, mime: sniffMime(bytes) };
  }
  const err = body.errors?.[0];
  const raw = `${err?.code ?? res.status}: ${err?.message ?? text.slice(0, 200)}`;
  console.error("Cloudflare Workers AI error", res.status, raw);
  throw new AppError(res.status === 401 || res.status === 403 ? "FORBIDDEN" : res.status === 429 ? "RATE_LIMITED" : "VALIDATION", friendly(res.status, err?.message ?? text));
}

function friendly(status: number, message: string) {
  if (status === 401 || status === 403 || /authentication|unauthori[sz]ed|invalid.*token/i.test(message)) return "API token Cloudflare sai hoặc thiếu quyền Workers AI. Super Admin kiểm tra lại trong Cài đặt tool.";
  if (/neuron|daily|free allocation|exceeded|quota|limit/i.test(message) || status === 429) return "Đã hết hạn mức miễn phí hôm nay của Cloudflare (10 000 neurons/ngày, đặt lại lúc 7 giờ sáng giờ Việt Nam). Thử lại sau hoặc chọn mô hình tiết kiệm hơn.";
  if (/flagged|nsfw|safety|content policy/i.test(message))
    return "Ảnh tạo ra bị bộ lọc an toàn của Cloudflare chặn (có thể do từ ngữ về bạo lực, máu, khuyên / xăm trên cơ thể, nội dung người lớn…). Hãy đổi cách mô tả hoặc thử seed khác — lượt này không bị tính vào hạn mức của bạn.";
  if (/could not route|no such model|not found/i.test(message)) return "Cloudflare không tìm thấy mô hình này (có thể đã đổi tên). Super Admin chọn mô hình khác trong Cài đặt tool.";
  return `Cloudflare báo lỗi: ${message.slice(0, 220)}`;
}

function sniffMime(b: Uint8Array) {
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49) return "image/webp";
  return "image/jpeg";
}
