// Mô hình nhận dạng giọng nói (chạy trên trình duyệt bằng Transformers.js). Dùng chung cho giao diện và worker.
//
// PhoWhisper (VinAI) là Whisper được huấn luyện thêm trên ~844 giờ tiếng Việt, nhận dạng tiếng Việt tốt hơn nhiều so với
// Whisper gốc cùng kích thước. Bản ONNX do cộng đồng chuyển đổi (huuquyet/PhoWhisper-*) chỉ có trọng số đầy đủ (fp32)
// và nén 8-bit (q8), không có 4-bit, nên cấu hình dtype khác với Whisper gốc.

type Dtype = string | Record<string, string>;

export type SttModel = {
  id: string;
  name: string;
  note: string;
  size: string;
  /** chỉ dùng cho tiếng Việt */
  vietnameseOnly?: boolean;
  dtype: { webgpu: Dtype; wasm: Dtype };
};

export const STT_MODELS: readonly SttModel[] = [
  {
    id: "huuquyet/PhoWhisper-small",
    name: "PhoWhisper Small",
    note: "Chính xác nhất cho tiếng Việt · khuyên dùng",
    size: "~250MB (CPU) / ~510MB (GPU)",
    vietnameseOnly: true,
    dtype: { webgpu: { encoder_model: "fp32", decoder_model_merged: "q8" }, wasm: "q8" },
  },
  {
    id: "huuquyet/PhoWhisper-base",
    name: "PhoWhisper Base",
    note: "Tiếng Việt · nhẹ, nhanh",
    size: "~77MB (CPU) / ~135MB (GPU)",
    vietnameseOnly: true,
    dtype: { webgpu: { encoder_model: "fp32", decoder_model_merged: "q8" }, wasm: "q8" },
  },
  {
    id: "onnx-community/whisper-small",
    name: "Whisper Small",
    note: "Đa ngôn ngữ · dùng khi nói tiếng Anh",
    size: "~250MB (CPU) / ~590MB (GPU)",
    dtype: { webgpu: { encoder_model: "fp32", decoder_model_merged: "q4" }, wasm: "q8" },
  },
  {
    id: "onnx-community/whisper-base",
    name: "Whisper Base",
    note: "Đa ngôn ngữ · nhanh nhất, kém chính xác với tiếng Việt",
    size: "~77MB",
    dtype: { webgpu: { encoder_model: "fp32", decoder_model_merged: "q4" }, wasm: "q8" },
  },
];

export const DEFAULT_STT_MODEL = STT_MODELS[0].id;

export function sttModel(id: string): SttModel {
  return STT_MODELS.find((m) => m.id === id) ?? STT_MODELS[0];
}
