import { logger } from "@/core/logger";

export type ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "BAD_REQUEST"
  | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION: 422,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  BAD_REQUEST: 400,
  INTERNAL: 500,
};

export class AppError extends Error {
  readonly status: number;
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.status = STATUS[code];
  }
}

export type ActionError = { code: ErrorCode; message: string; fields?: Record<string, string> };

/** Shape returned by Server Actions. */
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: ActionError };

export function fail(e: unknown): { ok: false; error: ActionError } {
  if (e instanceof AppError) {
    const fields =
      e.code === "VALIDATION" && e.details && typeof e.details === "object"
        ? (e.details as Record<string, string>)
        : undefined;
    return { ok: false, error: { code: e.code, message: e.message, fields } };
  }
  // Next.js control-flow errors (redirect / notFound) must propagate.
  if (e && typeof e === "object" && "digest" in e) throw e;
  logger.error("unhandled error", { error: e });
  return { ok: false, error: { code: "INTERNAL", message: "Đã xảy ra lỗi hệ thống" } };
}
