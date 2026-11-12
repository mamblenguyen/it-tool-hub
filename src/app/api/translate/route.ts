import { NextResponse } from "next/server";
import { z } from "zod";
import { getResolvedToolSetting } from "@/core/tool-settings";

const payloadSchema = z.object({
  text: z.string().trim().min(1).max(5000),
  sourceLanguage: z.enum(["en-US", "vi-VN"]).default("en-US"),
  targetLanguage: z.enum(["en-US", "vi-VN"]).default("vi-VN"),
});

async function getProviderConfig() {
  const provider = await getResolvedToolSetting("translate-studio", "TRANSLATION_PROVIDER", process.env.TRANSLATION_PROVIDER);
  const apiKey = await getResolvedToolSetting("translate-studio", "TRANSLATION_API_KEY", process.env.TRANSLATION_API_KEY);
  const apiUrl = await getResolvedToolSetting("translate-studio", "TRANSLATION_API_URL", process.env.TRANSLATION_API_URL);
  return { provider, apiKey, apiUrl };
}

function resolveEndpoint(baseUrl: string, path: string) {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (!trimmed) return trimmed;
  if (trimmed.endsWith(path)) return trimmed;
  if (trimmed.includes("/v1")) return `${trimmed}${path}`;
  return `${trimmed}/v1${path}`;
}

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const data = payloadSchema.parse(json);

    if (data.sourceLanguage === data.targetLanguage) {
      return NextResponse.json({
        status: "ok",
        translatedText: data.text,
        provider: process.env.TRANSLATION_PROVIDER ?? "local-inline",
        detectedLanguage: data.sourceLanguage,
      });
    }

    const { provider, apiKey, apiUrl } = await getProviderConfig();
    if (!provider || !apiKey || !apiUrl) {
      return NextResponse.json({
        status: "not_configured",
        message: "Chưa cấu hình Translation Provider. Thêm TRANSLATION_PROVIDER, TRANSLATION_API_KEY và TRANSLATION_API_URL trong Vercel Environment Variables.",
      }, { status: 200 });
    }

    const model = (await getResolvedToolSetting("translate-studio", "TRANSLATION_MODEL", process.env.TRANSLATION_MODEL ?? "gpt-4o-mini")) ?? "gpt-4o-mini";
    const endpoint = resolveEndpoint(apiUrl, "/chat/completions");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content: `You are a professional translator. Translate text from ${data.sourceLanguage} to ${data.targetLanguage}. Keep paragraph and line breaks when possible. Return only the translated text.`,
            },
            {
              role: "user",
              content: data.text,
            },
          ],
          temperature: 0.2,
        }),
        signal: controller.signal,
      });

      const payload = await response.json();
      if (!response.ok) {
        return NextResponse.json(
          {
            status: "error",
            message: payload?.error?.message ?? "Translation API trả về lỗi.",
          },
          { status: 400 },
        );
      }

      const content = payload?.choices?.[0]?.message?.content;
      const translatedText = typeof content === "string" ? content : Array.isArray(content) ? content.map((part) => (typeof part === "string" ? part : part?.text ?? "")).join("") : "";
      if (!translatedText.trim()) {
        return NextResponse.json({ status: "error", message: "Không nhận được bản dịch hợp lệ từ provider." }, { status: 400 });
      }

      return NextResponse.json({
        status: "ok",
        translatedText,
        provider,
        detectedLanguage: data.sourceLanguage,
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        message: error instanceof Error ? error.message : "Dữ liệu đầu vào không hợp lệ.",
      },
      { status: 400 },
    );
  }
}
