import "server-only";

import { db } from "@/core/db";
import { getToolSettings, type ToolKey } from "@/core/tools/registry";

const DEFAULT_TOOL_SETTINGS: Partial<Record<ToolKey, Record<string, string>>> = {
  docs: {
    TRYIT_ALLOWED_HOSTS: "",
    OPENAPI_MAX_MB: "20",
    OPENAPI_MAX_ENDPOINTS: "5000",
  },
  tasks: {
    TASKS_DEFAULT_VIEW: "board",
    TASKS_MAX_PROJECTS_PER_USER: "10",
  },
  voice: {
    VOICE_PROVIDER: "openai",
    VOICE_API_KEY: "",
    VOICE_API_URL: "https://api.openai.com/v1",
    VOICE_DEFAULT_LANGUAGE: "vi-VN",
  },
  "project-analyzer": {
    PROJECT_ANALYZER_MAX_UPLOAD_MB: "50",
    PROJECT_ANALYZER_ALLOW_GIT_URL: "true",
  },
  "image-studio": {
    IMAGE_STUDIO_MAX_FILE_MB: "20",
    IMAGE_STUDIO_DEFAULT_FORMAT: "webp",
  },
  "pdf-to-word": {
    PDF_TO_WORD_MAX_FILE_MB: "25",
    PDF_TO_WORD_ENABLE_OCR: "true",
  },
  "doc-compare": {
    DOC_COMPARE_MAX_FILE_MB: "20",
    DOC_COMPARE_MAX_PAGES: "200",
  },
  "speed-typing": {
    SPEED_TYPING_MAX_HISTORY: "100",
    SPEED_TYPING_DEFAULT_MODE: "english",
  },
  "listen-fill": {
    LISTEN_FILL_MAX_AUDIO_MB: "12",
    LISTEN_FILL_DEFAULT_LANG: "en-US",
  },
};

export async function getToolSettingsMap(tool: ToolKey) {
  const rows = await db.toolSetting.findMany({
    where: { tool },
    orderBy: { key: "asc" },
  });

  return Object.fromEntries(rows.map((row) => [row.key, row.value ?? ""])) as Record<string, string>;
}

export async function getToolSetting(tool: ToolKey, key: string) {
  const row = await db.toolSetting.findUnique({
    where: { tool_key: { tool, key } },
  });
  return row?.value ?? undefined;
}

export async function getResolvedToolSetting<T = string | undefined>(tool: ToolKey, key: string, fallback?: T): Promise<T | string | undefined> {
  const value = await getToolSetting(tool, key);
  if (value !== undefined && value !== null && value.trim() !== "") return value as T & string;
  const envValue = process.env[key];
  if (envValue !== undefined && envValue.trim() !== "") return envValue as T & string;
  const defaultValue = DEFAULT_TOOL_SETTINGS[tool]?.[key];
  if (defaultValue !== undefined && defaultValue.trim() !== "") return defaultValue as T & string;
  return fallback as T | string | undefined;
}

export async function resolveToolConfig(tool: ToolKey) {
  const configuredFields = getToolSettings(tool);
  const result: Record<string, string | undefined> = {};
  for (const field of configuredFields) {
    result[field.key] = await getResolvedToolSetting(tool, field.key);
  }
  for (const [key, value] of Object.entries(DEFAULT_TOOL_SETTINGS[tool] ?? {})) {
    if (!(key in result)) result[key] = value;
  }
  return result;
}

export async function setToolSetting(tool: ToolKey, key: string, value: string, secret = false) {
  const trimmed = value.trim();
  if (!trimmed) {
    await db.toolSetting.deleteMany({ where: { tool, key } });
    return;
  }

  await db.toolSetting.upsert({
    where: { tool_key: { tool, key } },
    create: { tool, key, value: trimmed, secret },
    update: { value: trimmed, secret },
  });
}
