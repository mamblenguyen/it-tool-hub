import { NextResponse } from "next/server";
import { assertSameOrigin, requireUser, toolRole } from "@/core/auth/session";
import { AppError } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { db } from "@/core/db";
import { addQuota, getCloudSettings, getQuota, runCloud } from "@/modules/ai-image-studio/cloud";
import { getStudioConfig } from "@/modules/ai-image-studio/config";
import { getGeminiKey, runGemini } from "@/modules/ai-image-studio/gemini";
import { cloudModel } from "@/modules/ai-image-studio/lib/cloud-models";
import { sniffImageType } from "@/modules/ai-image-studio/lib/image-io";

export const dynamic = "force-dynamic";
// Cloudflare thường trả ảnh trong 3–20 giây; Vercel Hobby cho tối đa 60 giây
export const maxDuration = 60;

const MAX_REF_BYTES = 1_500_000;
const MAX_TOTAL_BYTES = 4_000_000; // dưới giới hạn 4.5 MB / request của Vercel

/**
 * Tạo / sửa ảnh. Multipart: prompt, model, width, height, seed, image (0–4 ảnh tham chiếu).
 * - Mô hình Cloudflare (FLUX): token của Hub, miễn phí, tính vào hạn mức ảnh / ngày của người dùng.
 * - Mô hình Gemini: TRẢ PHÍ, dùng API key riêng mà người dùng đã lưu; không tính vào hạn mức của Hub.
 * Trả về ảnh (bytes) + header X-Seed, X-Model, X-Provider, X-Quota-Used, X-Quota-Limit (Cloudflare). Lỗi: JSON { error }.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    if (!toolRole(user, "ai-image-studio")) throw new AppError("FORBIDDEN", "Bạn chưa được cấp quyền dùng AI Image Studio");
    await rateLimit(`ai-studio-gen:${user.id}`, 12, 60_000);

    const settings = await getCloudSettings();
    const fd = await req.formData();
    const prompt = String(fd.get("prompt") ?? "").trim();
    if (prompt.length < 2 || prompt.length > 2000) throw new AppError("VALIDATION", "Mô tả phải dài 2–2000 ký tự.");
    const model = cloudModel(String(fd.get("model") ?? "")) ?? settings.defaultModel;
    const paid = model.provider === "gemini";
    let geminiKey: string | null = null;
    let quota: Awaited<ReturnType<typeof getQuota>> | null = null;
    if (paid) {
      if (!(await getStudioConfig()).gemini.enabled) throw new AppError("FORBIDDEN", "Quản trị đã tắt Gemini trên Hub này. Chọn mô hình FLUX.");
      geminiKey = await getGeminiKey(user.id);
      if (!geminiKey) throw new AppError("BAD_REQUEST", "Bạn chưa nhập API key Gemini của mình. Nhập key (trả phí) hoặc chọn mô hình FLUX miễn phí.");
    } else {
      if (!settings.credentials) throw new AppError("BAD_REQUEST", "Chưa cấu hình Cloudflare Workers AI. Super Admin nhập Account ID và API token trong Cài đặt tool → AI Image Studio.");
      quota = await getQuota(user.id, settings.dailyLimit);
      if (quota.left <= 0) throw new AppError("RATE_LIMITED", `Bạn đã dùng hết ${quota.limit} ảnh miễn phí hôm nay. Hạn mức đặt lại lúc 7 giờ sáng (giờ Việt Nam).`);
    }
    const width = Number(fd.get("width") ?? 1024);
    const height = Number(fd.get("height") ?? 1024);
    const okSide = (v: number) => Number.isInteger(v) && v >= 256 && v <= 1536 && v % 16 === 0;
    if (!okSide(width) || !okSide(height) || width * height > 1536 * 1024) throw new AppError("VALIDATION", "Kích thước ảnh không hợp lệ.");
    const seedRaw = Number(fd.get("seed"));
    const seed = Number.isInteger(seedRaw) && seedRaw >= 0 && seedRaw <= 2_147_483_647 ? seedRaw : Math.floor(Math.random() * 2_147_483_647);

    const files = fd.getAll("image").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length && !model.edit) throw new AppError("VALIDATION", `${model.name} không nhận ảnh tham chiếu — chọn FLUX.2 hoặc Gemini.`);
    if (files.length > model.maxRefs) throw new AppError("VALIDATION", `Tối đa ${model.maxRefs} ảnh tham chiếu.`);
    let total = 0;
    const images: Blob[] = [];
    for (const f of files) {
      total += f.size;
      if (f.size > MAX_REF_BYTES || total > MAX_TOTAL_BYTES) throw new AppError("VALIDATION", "Ảnh tham chiếu quá lớn.");
      const bytes = new Uint8Array(await f.arrayBuffer());
      const kind = sniffImageType(bytes.subarray(0, 16));
      if (kind !== "jpeg" && kind !== "png" && kind !== "webp") throw new AppError("VALIDATION", "Ảnh tham chiếu phải là JPEG, PNG hoặc WebP.");
      images.push(new Blob([bytes], { type: `image/${kind}` }));
    }

    // Khách mua gói dùng chung hạn mức ảnh / ngày của gói (token Cloudflare là của chủ nền tảng)
    if (!paid && user.isCustomer) {
      const sub = await db.subscription.findUnique({ where: { workspaceId: user.workspaceId }, include: { plan: { select: { aiPerDay: true } } } });
      await rateLimit(`ai-studio-ws:${user.workspaceId}`, sub?.plan.aiPerDay ?? 0, 24 * 60 * 60_000).catch(() => {
        throw new AppError("RATE_LIMITED", "Không gian của bạn đã dùng hết hạn mức ảnh trong ngày của gói.");
      });
    }

    const out = paid ? await runGemini(geminiKey!, { model, prompt, width, height, images }) : await runCloud(settings.credentials!, { model, prompt, width, height, seed, images });
    if (!paid) await addQuota(user.id, 1);
    return new NextResponse(Buffer.from(out.bytes), {
      headers: {
        "Content-Type": out.mime,
        "Cache-Control": "no-store",
        "X-Seed": String(seed),
        "X-Model": model.id,
        "X-Provider": model.provider,
        ...(quota ? { "X-Quota-Used": String(quota.used + 1), "X-Quota-Limit": String(quota.limit) } : {}),
      },
    });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    console.error("ai-image-studio generate failed", e);
    return NextResponse.json({ error: "Lỗi hệ thống khi tạo ảnh" }, { status: 500 });
  }
}
