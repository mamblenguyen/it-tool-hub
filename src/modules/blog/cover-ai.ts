import "server-only";
import { db } from "@/core/db";
import { automationSettings } from "@/core/automation";
import { apiError, extractImage, imagePrompt } from "./cover-model";

const BASE = "https://generativelanguage.googleapis.com/v1beta";

async function post(url: string, key: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key, ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, json };
}

/** Hỏi Gemini một ảnh nền. Thử kiểu Interactions (tài liệu mới), nếu bị từ chối thì thử generateContent. */
export async function requestBackground(title: string, keyword: string, key: string, model: string): Promise<{ bytes: Buffer; mime: string } | { error: string }> {
  const prompt = imagePrompt(title, keyword);
  const attempts = [
    () => post(`${BASE}/interactions`, key, { model, input: prompt, response_format: { type: "image", aspect_ratio: "16:9", mime_type: "image/jpeg" } }, { "Api-Revision": "2026-05-20" }),
    () => post(`${BASE}/models/${model}:generateContent`, key, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "16:9" } } }),
  ];
  let last = "";
  for (const attempt of attempts) {
    try {
      const r = await attempt();
      const img = extractImage(r.json);
      if (img) return { bytes: Buffer.from(img.data, "base64"), mime: img.mime };
      last = `${r.status} ${apiError(r.json) || "không có ảnh trong câu trả lời"}`;
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
    }
  }
  return { error: last };
}

/**
 * Tạo ảnh nền AI cho bài và lưu vào database. Không bao giờ làm hỏng việc soạn bài:
 * lỗi nào cũng chỉ trả về một dòng ghi chú, ảnh bìa tự quay về hình vẽ sẵn.
 */
export async function makeCoverBackground(postId: string, title: string, keyword: string): Promise<string> {
  try {
    const s = await automationSettings();
    if (!s.imageKey) return "Ảnh bìa: dùng hình vẽ sẵn (chưa nhập khóa Gemini tạo ảnh ở /admin/automation)";
    const r = await requestBackground(title, keyword, s.imageKey, s.imageModel);
    if ("error" in r) return `Ảnh bìa: Gemini không tạo được ảnh (${r.error}), dùng hình vẽ sẵn`;
    await db.post.update({ where: { id: postId }, data: { coverBg: new Uint8Array(r.bytes), coverMime: r.mime } });
    return "Ảnh bìa: đã tạo ảnh nền AI";
  } catch (e) {
    return `Ảnh bìa: lỗi ${e instanceof Error ? e.message.slice(0, 120) : "không rõ"}, dùng hình vẽ sẵn`;
  }
}
