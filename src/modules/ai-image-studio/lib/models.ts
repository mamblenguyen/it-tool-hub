// Mô hình AI chạy TRONG TRÌNH DUYỆT của người dùng (xoá nền, phóng to) — tải miễn phí một lần từ Hugging Face rồi lưu trong
// bộ nhớ đệm của trình duyệt. Tạo / sửa ảnh dùng Cloudflare Workers AI: xem cloud-models.ts. Giấy phép: docs/ai-studio/MODELS.md.

export type ModelTask = "background" | "upscale";
export type ModelFile = { path: string; bytes: number };

export type ModelInfo = {
  id: string;
  task: ModelTask;
  name: string;
  /** Repo Hugging Face */
  repo: string;
  /** File cần tải (dung lượng theo repo mặc định) */
  files: readonly ModelFile[];
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  /** "webgpu": bắt buộc card đồ hoạ qua WebGPU · "any": GPU nếu có, không thì CPU (chậm hơn) */
  runtime: "webgpu" | "any";
  description: string;
  /** Dùng cho công cụ nào */
  usedBy: string;
};


export const MODELS: readonly ModelInfo[] = [
  {
    id: "u2net",
    task: "background",
    name: "U²-Net (mô hình mặc định của rembg)",
    repo: "BritishWerewolf/U-2-Net",
    files: [{ path: "onnx/model.onnx", bytes: 176_000_000 }],
    license: "Apache-2.0",
    licenseUrl: "https://github.com/xuebinqin/U-2-Net/blob/master/LICENSE",
    sourceUrl: "https://huggingface.co/BritishWerewolf/U-2-Net",
    runtime: "any",
    description: "Tách nền ổn định cho mọi loại ảnh (người, sản phẩm, đồ vật, động vật), chạy được trên mọi máy (GPU hoặc CPU).",
    usedBy: "Xoá nền",
  },
  {
    id: "modnet",
    task: "background",
    name: "MODNet (nhẹ, chân dung)",
    repo: "Xenova/modnet",
    files: [{ path: "onnx/model.onnx", bytes: 25_900_000 }],
    license: "Apache-2.0",
    licenseUrl: "https://github.com/ZHKKKe/MODNet/blob/master/LICENSE",
    sourceUrl: "https://huggingface.co/Xenova/modnet",
    runtime: "any",
    description: "Rất nhẹ (26 MB), chạy tốt cả trên máy yếu, tối ưu cho ảnh chân dung người.",
    usedBy: "Xoá nền",
  },
  {
    id: "swin2sr-x2",
    task: "upscale",
    name: "Swin2SR ×2 (classical)",
    repo: "Xenova/swin2SR-classical-sr-x2-64",
    files: [{ path: "onnx/model.onnx", bytes: 54_000_000 }],
    license: "Apache-2.0",
    licenseUrl: "https://huggingface.co/caidas/swin2SR-classical-sr-x2-64",
    sourceUrl: "https://huggingface.co/Xenova/swin2SR-classical-sr-x2-64",
    runtime: "any",
    description: "Phóng to 2 lần, giữ nét chi tiết của ảnh sạch (ảnh chụp tốt, ảnh tạo bằng AI).",
    usedBy: "Phóng to ×2",
  },
  {
    id: "swin2sr-x4",
    task: "upscale",
    name: "Swin2SR ×4 (real-world, khử nhiễu)",
    repo: "Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr",
    files: [{ path: "onnx/model.onnx", bytes: 53_000_000 }],
    license: "Apache-2.0",
    licenseUrl: "https://huggingface.co/caidas/swin2SR-realworld-sr-x4-64-bsrgan-psnr",
    sourceUrl: "https://huggingface.co/Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr",
    runtime: "any",
    description: "Phóng to 4 lần, huấn luyện trên ảnh đời thực (nhiễu, nén JPEG, mờ) nên vừa phóng to vừa khử nhiễu.",
    usedBy: "Phóng to ×4, ×2 khử nhiễu",
  },
];

export const modelById = (id: string) => MODELS.find((m) => m.id === id);
export const modelBytes = (m: ModelInfo) => m.files.reduce((s, f) => s + f.bytes, 0);

export function formatBytes(bytes: number) {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

/** Repo Hugging Face hợp lệ: "owner/name" */
export const isRepoId = (v: string) => /^[A-Za-z0-9][\w.-]{0,95}\/[\w.-]{1,96}$/.test(v);

/** Địa chỉ gốc tải mô hình (Hugging Face hoặc bản sao do quản trị tự đặt), luôn kết thúc không có "/" */
export function normalizeHost(raw: string) {
  const v = raw.trim().replace(/\/+$/, "");
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.hostname === "localhost" ? v : "https://huggingface.co";
  } catch {
    return "https://huggingface.co";
  }
}

export const fileUrl = (host: string, repo: string, path: string) => `${host}/${repo}/resolve/main/${path}`;
