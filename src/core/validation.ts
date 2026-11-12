import { z } from "zod";
import { AppError } from "./errors";

/** Validates input with a zod schema; failures become a VALIDATION AppError with per-field messages. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const issue of r.error.issues) fields[issue.path.join(".") || "_"] ??= issue.message;
  throw new AppError("VALIDATION", "Dữ liệu không hợp lệ", fields);
}

export const emailSchema = z.string().trim().email("Email không hợp lệ").max(254).transform((v) => v.toLowerCase());

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Bắt buộc").max(200),
});

export const PASSWORD_MIN = 10;
export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN, `Mật khẩu tối thiểu ${PASSWORD_MIN} ký tự`)
  .max(200, "Mật khẩu quá dài");

export const changePasswordSchema = z
  .object({
    current: z.string().min(1, "Bắt buộc"),
    next: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { path: ["confirm"], message: "Mật khẩu nhập lại không khớp" })
  .refine((v) => v.next !== v.current, { path: ["next"], message: "Mật khẩu mới phải khác mật khẩu hiện tại" });

export const userCreateSchema = z.object({
  name: z.string().trim().min(1, "Bắt buộc").max(120),
  email: emailSchema,
  password: newPasswordSchema,
  systemRole: z.enum(["SUPER_ADMIN", "USER"]).default("USER"),
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(1, "Bắt buộc").max(120).optional(),
  systemRole: z.enum(["SUPER_ADMIN", "USER"]).optional(),
  active: z.boolean().optional(),
});
