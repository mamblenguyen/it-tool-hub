import "server-only";
import { databaseUrl } from "@/core/db-config";

/** Khóa để mã hóa bí mật lưu trong database: không nằm trong database hay bản sao lưu. */
export const serverSecret = () => process.env.SETTINGS_KEY || databaseUrl() || "";
