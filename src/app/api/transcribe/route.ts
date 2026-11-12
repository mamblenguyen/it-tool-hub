import { NextResponse } from "next/server";
import { getResolvedToolSetting } from "@/core/tool-settings";

function resolveEndpoint(baseUrl: string, path: string) {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (!trimmed) return trimmed;
  if (trimmed.endsWith(path)) return trimmed;
  if (trimmed.includes("/v1")) return `${trimmed}${path}`;
  return `${trimmed}/v1${path}`;
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const language = String(formData.get("language") ?? "en-US");

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ status: "error", message: "Thiếu file âm thanh hợp lệ." }, { status: 400 });
    }

    if (file.size > 3.5 * 1024 * 1024) {
      return NextResponse.json({ status: "error", message: "File âm thanh vượt giới hạn 3.5 MB của phiên bản hiện tại. Vui lòng dùng file nhỏ hơn." }, { status: 400 });
    }

    const provider = await getResolvedToolSetting("translate-studio", "AUDIO_PROVIDER", process.env.AUDIO_PROVIDER);
    const apiKey = await getResolvedToolSetting("translate-studio", "AUDIO_API_KEY", process.env.AUDIO_API_KEY);
    const apiUrl = await getResolvedToolSetting("translate-studio", "AUDIO_API_URL", process.env.AUDIO_API_URL);
    if (!provider || !apiKey || !apiUrl) {
      return NextResponse.json({
        status: "not_configured",
        message: "Chưa cấu hình Audio Provider. Thêm AUDIO_PROVIDER, AUDIO_API_KEY và AUDIO_API_URL nếu bạn muốn gửi file âm thanh tới dịch vụ nhận diện.",
      }, { status: 200 });
    }

    const endpoint = resolveEndpoint(apiUrl, "/audio/transcriptions");
    const model = (await getResolvedToolSetting("translate-studio", "AUDIO_MODEL", process.env.AUDIO_MODEL ?? "whisper-1")) ?? "whisper-1";
    const normalizedLanguage = language.replace("-", "").replace("_", "");

    const body = new FormData();
    body.append("file", file, file.name);
    body.append("model", model);
    if (normalizedLanguage) {
      body.append("language", normalizedLanguage.slice(0, 2));
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body,
    });

    const payload = await response.json();
    if (!response.ok) {
      return NextResponse.json(
        {
          status: "error",
          message: payload?.error?.message ?? payload?.detail ?? "Audio API trả về lỗi.",
        },
        { status: 400 },
      );
    }

    const transcript = payload?.text ?? payload?.transcript ?? payload?.output_text ?? "";
    if (!transcript || !String(transcript).trim()) {
      return NextResponse.json({ status: "error", message: "Không nhận được văn bản từ provider âm thanh." }, { status: 400 });
    }

    return NextResponse.json({
      status: "ok",
      provider,
      transcript: String(transcript),
      message: "Đã nhận dạng âm thanh thành công.",
    });
  } catch (error) {
    return NextResponse.json({ status: "error", message: error instanceof Error ? error.message : "Không thể xử lý âm thanh." }, { status: 400 });
  }
}
