import { z } from "zod";
import { AppError } from "@/core/errors";
import { SLUG_RE } from "@/core/slug";

export const slugSchema = z.string().min(1, "Bắt buộc").max(80).regex(SLUG_RE, "Slug chỉ gồm chữ thường, số và dấu gạch ngang");

const optionalText = (max: number) =>
  z.string().max(max).optional().nullable().transform((v) => (v && v.trim() ? v.trim() : null));

/** Optional id from a form: an empty select arrives as "" and means "none". */
const optionalId = z
  .string()
  .max(64)
  .optional()
  .nullable()
  .transform((v) => (v && v.trim() ? v.trim() : null));

const optionalUrl = z
  .string()
  .max(500)
  .optional()
  .nullable()
  .transform((v) => (v && v.trim() ? v.trim() : null))
  .refine((v) => v === null || /^https?:\/\//i.test(v) || v.startsWith("/"), "URL phải bắt đầu bằng http(s):// hoặc /");

export const documentInput = z.object({
  spaceId: z.string().min(1),
  categoryId: optionalId,
  title: z.string().trim().min(1, "Bắt buộc").max(200),
  slug: slugSchema,
  summary: optionalText(500),
  content: z.string().max(500_000),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  seoTitle: optionalText(160),
  seoDescription: optionalText(320),
  canonicalUrl: optionalUrl,
  ogImage: optionalUrl,
  position: z.number().int().min(0).max(100000).default(0),
  note: optionalText(200),
});
export type DocumentInput = z.infer<typeof documentInput>;

export const documentStatus = z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]);

export const categoryInput = z.object({
  spaceId: z.string().min(1),
  parentId: optionalId,
  title: z.string().trim().min(1, "Bắt buộc").max(120),
  slug: slugSchema,
  position: z.number().int().min(0).max(100000).default(0),
});

export const spaceInput = z.object({
  title: z.string().trim().min(1, "Bắt buộc").max(120),
  slug: slugSchema,
  description: optionalText(500),
  isPublic: z.boolean().default(true),
});

export const navItemInput = z.object({
  spaceId: z.string().min(1),
  location: z.enum(["HEADER", "FOOTER"]),
  label: z.string().trim().min(1).max(60),
  url: z.string().trim().max(500).refine((v) => /^https?:\/\//i.test(v) || (v.startsWith("/") && !v.startsWith("//")), "URL không hợp lệ"),
  position: z.number().int().min(0).default(0),
});

export const httpMethod = z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

export const endpointInput = z.object({
  groupId: z.string().min(1),
  slug: slugSchema,
  method: httpMethod,
  path: z.string().trim().min(1).max(300).startsWith("/", "Path phải bắt đầu bằng /"),
  summary: z.string().trim().min(1).max(200),
  description: optionalText(20000),
  authRequired: z.boolean().default(false),
  authScheme: optionalText(60),
  requiredScopes: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  deprecated: z.boolean().default(false),
  deprecatedNote: optionalText(500),
  published: z.boolean().default(true),
  requestContentType: optionalText(100),
  requestBodySchemaJson: optionalText(100_000),
  requestBodyExampleJson: optionalText(100_000),
  parameters: z
    .array(
      z.object({
        location: z.enum(["PATH", "QUERY", "HEADER", "COOKIE"]),
        name: z.string().trim().min(1).max(100),
        required: z.boolean().default(false),
        type: z.string().trim().min(1).max(40).default("string"),
        description: optionalText(1000),
        example: optionalText(200),
      }),
    )
    .max(60)
    .default([]),
  responses: z
    .array(
      z.object({
        statusCode: z.number().int().min(100).max(599),
        description: optionalText(1000),
        exampleJson: optionalText(100_000),
      }),
    )
    .max(30)
    .default([]),
});
export type EndpointInput = z.infer<typeof endpointInput>;

export const feedbackInput = z.object({
  documentId: z.string().min(1),
  helpful: z.boolean(),
  comment: optionalText(1000),
});

export const errorCodeInput = z.object({
  spaceId: z.string().min(1),
  code: z.string().trim().min(1).max(60),
  httpStatus: z.number().int().min(100).max(599),
  title: z.string().trim().min(1).max(160),
  description: optionalText(2000),
  resolution: optionalText(2000),
});

export function parseJsonField(value: string | null, field: string): unknown {
  if (value === null) return null;
  try {
    return JSON.parse(value);
  } catch {
    throw new AppError("VALIDATION", "JSON không hợp lệ", { [field]: "JSON không hợp lệ" });
  }
}

/** Parse with Zod and convert failures into an AppError carrying per-field messages. */
export { parseInput } from "@/core/validation";

export function toStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}
