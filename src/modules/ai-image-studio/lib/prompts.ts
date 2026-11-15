// Prompt Builder và preset phong cách — hoàn toàn dựa trên mẫu + quy tắc (không dùng mô hình ngôn ngữ / API nào).
// Nhãn tiếng Việt cho người dùng, giá trị tiếng Anh vì mô hình Stable Diffusion hiểu tiếng Anh.

export type Option = { value: string; label: string };

export const DEFAULT_NEGATIVE = "blurry, low quality, lowres, jpeg artifacts, watermark, text, signature, deformed, bad anatomy, extra fingers, cropped";

export type StylePreset = { id: string; label: string; positive: string; negative: string };

/** 12 preset của trình tạo ảnh. `positive` được nối SAU mô tả của người dùng. */
export const STYLE_PRESETS: readonly StylePreset[] = [
  { id: "none", label: "Không dùng preset", positive: "", negative: "" },
  { id: "photorealistic", label: "Ảnh chân thực", positive: "photorealistic, ultra detailed, natural lighting, 35mm photograph, sharp focus", negative: "cartoon, illustration, painting, cgi" },
  { id: "portrait", label: "Chân dung", positive: "portrait photo, detailed face, soft studio lighting, shallow depth of field, 85mm lens", negative: "deformed face, cross-eyed, extra limbs" },
  { id: "landscape", label: "Phong cảnh", positive: "breathtaking landscape, wide angle, golden hour, dramatic sky, highly detailed", negative: "people, text" },
  { id: "architecture", label: "Kiến trúc", positive: "architectural photography, modern building, clean lines, symmetrical composition, blue hour", negative: "distorted perspective" },
  { id: "product", label: "Ảnh sản phẩm", positive: "professional product photography, studio lighting, clean white background, soft shadow, commercial", negative: "clutter, messy background" },
  { id: "anime", label: "Anime", positive: "anime style, cel shading, vibrant colors, detailed illustration, studio anime key visual", negative: "photo, realistic, 3d render" },
  { id: "illustration", label: "Minh hoạ", positive: "digital illustration, flat colors, clean lines, storybook style", negative: "photo, realistic" },
  { id: "digital-art", label: "Digital art", positive: "digital art, concept art, trending on artstation, highly detailed, dramatic lighting", negative: "photo" },
  { id: "logo", label: "Ý tưởng logo", positive: "minimalist logo concept, vector style, flat design, simple shapes, centered, white background", negative: "photo, realistic, gradient mess, complex details" },
  { id: "fantasy", label: "Fantasy", positive: "epic fantasy art, magical atmosphere, glowing light, intricate details, cinematic", negative: "modern, photo" },
  { id: "food", label: "Ảnh món ăn", positive: "food photography, appetizing, close-up, natural window light, shallow depth of field, rustic table", negative: "unappetizing, plastic" },
  { id: "interior", label: "Thiết kế nội thất", positive: "interior design, cozy modern living room, natural light, architectural digest style, wide angle", negative: "clutter, distorted furniture" },
];

export const presetById = (id: string) => STYLE_PRESETS.find((p) => p.id === id) ?? STYLE_PRESETS[0];

/** Ghép mô tả của người dùng với preset; bỏ phần trùng lặp, chuẩn hoá dấu phẩy / khoảng trắng. */
export function applyPreset(prompt: string, negative: string, presetId: string) {
  const preset = presetById(presetId);
  return { prompt: joinParts([prompt, preset.positive]), negative: joinParts([negative, preset.negative]) };
}

export function joinParts(parts: readonly string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    for (const raw of part.split(",")) {
      const t = raw.replace(/\s+/g, " ").trim();
      const key = t.toLowerCase();
      if (!t || seen.has(key)) continue;
      seen.add(key);
      out.push(t);
    }
  }
  return out.join(", ");
}

// ---------- Prompt Builder ----------

export const BUILDER = {
  style: [
    { value: "", label: "— Không chọn —" },
    { value: "photorealistic photo", label: "Ảnh chụp chân thực" },
    { value: "cinematic film still", label: "Cảnh phim điện ảnh" },
    { value: "digital painting", label: "Tranh kỹ thuật số" },
    { value: "oil painting", label: "Tranh sơn dầu" },
    { value: "watercolor painting", label: "Màu nước" },
    { value: "anime illustration", label: "Anime" },
    { value: "3d render, octane render", label: "3D render" },
    { value: "pixel art", label: "Pixel art" },
    { value: "pencil sketch", label: "Phác thảo bút chì" },
    { value: "flat vector illustration", label: "Vector phẳng" },
    { value: "isometric illustration", label: "Isometric" },
  ],
  lighting: [
    { value: "", label: "— Không chọn —" },
    { value: "soft natural light", label: "Ánh sáng tự nhiên dịu" },
    { value: "golden hour lighting", label: "Giờ vàng (hoàng hôn)" },
    { value: "dramatic lighting, strong shadows", label: "Kịch tính, bóng đổ mạnh" },
    { value: "studio lighting", label: "Đèn studio" },
    { value: "neon lights, cyberpunk glow", label: "Đèn neon" },
    { value: "backlit, rim light", label: "Ngược sáng, viền sáng" },
    { value: "moonlight, night scene", label: "Ánh trăng, ban đêm" },
    { value: "volumetric light rays", label: "Tia sáng xuyên không khí" },
  ],
  camera: [
    { value: "", label: "— Không chọn —" },
    { value: "close-up shot", label: "Cận cảnh" },
    { value: "medium shot", label: "Trung cảnh" },
    { value: "wide shot", label: "Toàn cảnh" },
    { value: "aerial view, drone shot", label: "Từ trên cao (drone)" },
    { value: "low angle shot", label: "Góc thấp nhìn lên" },
    { value: "top-down view, flat lay", label: "Nhìn thẳng từ trên xuống" },
    { value: "macro photography", label: "Macro" },
    { value: "portrait, 85mm lens, bokeh", label: "Chân dung xoá phông" },
  ],
  environment: [
    { value: "", label: "— Không chọn —" },
    { value: "in a modern city street", label: "Phố thị hiện đại" },
    { value: "in a lush forest", label: "Rừng xanh" },
    { value: "on a tropical beach", label: "Bãi biển nhiệt đới" },
    { value: "in snowy mountains", label: "Núi tuyết" },
    { value: "in a cozy room", label: "Căn phòng ấm cúng" },
    { value: "in a futuristic sci-fi setting", label: "Viễn tưởng tương lai" },
    { value: "in outer space", label: "Ngoài vũ trụ" },
    { value: "in a traditional Vietnamese village", label: "Làng quê Việt Nam" },
    { value: "on a plain studio background", label: "Phông studio trơn" },
  ],
  color: [
    { value: "", label: "— Không chọn —" },
    { value: "vibrant colors", label: "Rực rỡ" },
    { value: "pastel colors", label: "Pastel" },
    { value: "monochrome, black and white", label: "Đen trắng" },
    { value: "warm color palette", label: "Tông ấm" },
    { value: "cool blue tones", label: "Tông lạnh (xanh)" },
    { value: "muted earthy tones", label: "Tông đất trầm" },
    { value: "teal and orange color grading", label: "Teal & cam (điện ảnh)" },
  ],
  composition: [
    { value: "", label: "— Không chọn —" },
    { value: "rule of thirds composition", label: "Bố cục 1/3" },
    { value: "centered composition, symmetrical", label: "Chính giữa, đối xứng" },
    { value: "minimalist composition, negative space", label: "Tối giản, nhiều khoảng trống" },
    { value: "leading lines", label: "Đường dẫn hướng" },
    { value: "dynamic diagonal composition", label: "Đường chéo năng động" },
  ],
  quality: [
    { value: "", label: "— Không chọn —" },
    { value: "highly detailed, sharp focus", label: "Chi tiết cao, nét" },
    { value: "masterpiece, best quality, highly detailed", label: "Chất lượng tối đa" },
    { value: "8k, ultra detailed, professional", label: "8K chuyên nghiệp" },
    { value: "simple, clean", label: "Đơn giản, sạch" },
  ],
} as const satisfies Record<string, readonly Option[]>;

export type BuilderField = keyof typeof BUILDER;
export const BUILDER_FIELDS: readonly { key: BuilderField; label: string }[] = [
  { key: "style", label: "Phong cách" },
  { key: "lighting", label: "Ánh sáng" },
  { key: "camera", label: "Góc chụp" },
  { key: "environment", label: "Môi trường / bối cảnh" },
  { key: "color", label: "Màu sắc" },
  { key: "composition", label: "Bố cục" },
  { key: "quality", label: "Chất lượng" },
];

export const NEGATIVE_GROUPS: readonly { id: string; label: string; value: string }[] = [
  { id: "quality", label: "Ảnh kém chất lượng", value: "blurry, low quality, lowres, jpeg artifacts, noisy" },
  { id: "text", label: "Chữ, watermark", value: "text, watermark, signature, logo" },
  { id: "anatomy", label: "Lỗi cơ thể", value: "deformed, bad anatomy, extra fingers, extra limbs, mutated hands" },
  { id: "crop", label: "Bị cắt / lệch khung", value: "cropped, out of frame, cut off" },
  { id: "style", label: "Hoạt hình (khi muốn ảnh thật)", value: "cartoon, anime, illustration, 3d render" },
];

export type BuilderInput = { subject: string; details: string } & Partial<Record<BuilderField, string>> & { negatives: readonly string[]; extraNegative: string };

export function buildPrompt(input: BuilderInput) {
  const style = input.style ?? "";
  const parts = [style && input.subject ? `${style} of ${input.subject.trim()}` : style || input.subject, input.details, input.environment ?? "", input.camera ?? "", input.lighting ?? "", input.color ?? "", input.composition ?? "", input.quality ?? ""];
  const negatives = NEGATIVE_GROUPS.filter((g) => input.negatives.includes(g.id)).map((g) => g.value);
  return { prompt: joinParts(parts), negative: joinParts([...negatives, input.extraNegative]) };
}

/** SD dùng tối đa 77 token; ước lượng thô (≈ số từ + dấu câu) để cảnh báo prompt quá dài. */
export const approxTokens = (text: string) => (text.match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? []).length;
export const PROMPT_TOKEN_LIMIT = 75;
