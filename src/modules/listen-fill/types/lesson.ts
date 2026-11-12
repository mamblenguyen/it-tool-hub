/**
 * Schema bài nghe của Nghe & điền từ (phiên bản 1).
 * Bài đã xuất bản: bài mẫu hệ thống ở public/listen-fill-data/, bài xuất bản từ Content Studio trong database (ListenLesson).
 * Bản nháp nằm trong IndexedDB của trình duyệt người soạn.
 */

export const SCHEMA_VERSION = 1;

export const LANGUAGES = {
  en: { label: "English", locales: ["en-US", "en-GB"], folder: "english", flag: "🇬🇧" },
  ja: { label: "Japanese", locales: ["ja-JP"], folder: "japanese", flag: "🇯🇵" },
  zh: { label: "Chinese", locales: ["zh-CN", "zh-TW"], folder: "chinese", flag: "🇨🇳" },
  ko: { label: "Korean", locales: ["ko-KR"], folder: "korean", flag: "🇰🇷" },
  fr: { label: "French", locales: ["fr-FR"], folder: "french", flag: "🇫🇷" },
  de: { label: "German", locales: ["de-DE"], folder: "german", flag: "🇩🇪" },
  es: { label: "Spanish", locales: ["es-ES"], folder: "spanish", flag: "🇪🇸" },
  vi: { label: "Tiếng Việt", locales: ["vi-VN"], folder: "vietnamese", flag: "🇻🇳" },
} as const;

export type LanguageCode = keyof typeof LANGUAGES;
export const LANGUAGE_CODES = Object.keys(LANGUAGES) as LanguageCode[];

export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type Level = (typeof LEVELS)[number];

export const CATEGORIES = ["Daily Life", "Travel", "Business", "Technology", "Hotel", "Shopping", "Communication", "IT", "Food", "Health", "Education"] as const;

export const QUESTION_TYPES = ["missing-word", "missing-phrase", "full-sentence", "dictation"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  "missing-word": "Điền từ còn thiếu",
  "missing-phrase": "Điền cụm từ còn thiếu",
  "full-sentence": "Nghe và gõ lại cả câu",
  dictation: "Chép chính tả cả đoạn",
};

/** Ký hiệu chỗ trống trong câu hỏi. */
export const BLANK = "____";

export type Question = {
  id: string;
  type: QuestionType;
  /** Câu/đoạn được đọc cho câu hỏi này (TTS đọc đúng nội dung này) */
  text: string;
  /** Câu hiển thị có chỗ trống "____" (chỉ với missing-word / missing-phrase) */
  sentence?: string;
  /** Đáp án chính */
  answer: string;
  /** Các đáp án được chấp nhận (gồm cả đáp án chính), vd. dạng rút gọn "I'm" / "I am" */
  acceptedAnswers: string[];
  hint?: string;
  explanation?: string;
  /** Bản dịch câu (hiện sau khi trả lời) */
  translation?: string;
  points: number;
  /** Phân biệt hoa/thường (mặc định không) */
  caseSensitive?: boolean;
  /** Bắt buộc đúng dấu câu (mặc định không) */
  strictPunctuation?: boolean;
  /** Đoạn audio MP3 dành cho câu hỏi (giây). Không có thì phát cả file. */
  audioStart?: number;
  audioEnd?: number;
};

export type VocabularyItem = { term: string; reading?: string; meaning: string; note?: string };

export type AudioConfig = {
  /** mp3: chỉ dùng file; tts: chỉ dùng giọng đọc trình duyệt; auto: MP3 nếu có, không thì TTS */
  mode: "mp3" | "tts" | "auto";
  /** Đường dẫn MP3 tính từ gốc website, vd. /listen-fill-data/audio/english/hotel-001.mp3 — hoặc "idb:<key>" với bản nháp */
  src?: string;
  ttsEnabled: boolean;
  ttsRate?: number;
  ttsPitch?: number;
  /** Tên voice ưu tiên (nếu trình duyệt có) */
  ttsVoice?: string;
};

export type Lesson = {
  schemaVersion: number;
  id: string;
  title: string;
  description: string;
  language: LanguageCode;
  locale: string;
  level: Level;
  category: string;
  tags: string[];
  status: "draft" | "published";
  /** Thời lượng (giây) — ước lượng nếu dùng TTS */
  duration?: number;
  transcript: string;
  translation?: string;
  vocabulary: VocabularyItem[];
  audio: AudioConfig;
  questions: Question[];
  featured?: boolean;
  /** Bài mẫu đi kèm hệ thống (không trộn với nội dung thật khi xuất) */
  demo?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

/** Thông tin rút gọn trong manifest để hiển thị danh sách mà không phải tải mọi bài. */
export type LessonSummary = Pick<Lesson, "id" | "title" | "description" | "language" | "level" | "category" | "tags" | "duration" | "featured" | "demo" | "updatedAt"> & {
  questionCount: number;
  hasMp3: boolean;
  /** File JSON chứa bài (tương đối với /listen-fill-data/) */
  file: string;
};

export type Manifest = {
  schemaVersion: number;
  generatedAt: string;
  lessons: LessonSummary[];
};

export type LessonFile = { schemaVersion: number; language: LanguageCode; lessons: Lesson[] };

export const DATA_BASE = "/listen-fill-data";
