"use server";

import { z } from "zod";
import { requireUser } from "@/core/auth/session";
import { AppError, type ActionResult } from "@/core/errors";
import { audit } from "@/core/audit";
import { run } from "@/core/actions/_util";
import { parseInput } from "@/core/validation";

const usageSchema = z.object({
  kind: z.enum(["tts", "stt"]),
  /** voice id or model id */
  engine: z.string().max(100),
  characters: z.number().int().min(0).max(10_000_000).optional(),
  seconds: z.number().min(0).max(1_000_000).optional(),
});

/**
 * Records that the tool was used (for the activity log). Only metadata is sent — the text and the audio
 * never leave the browser.
 */
export async function logVoiceUsage(raw: z.input<typeof usageSchema>): Promise<ActionResult<void>> {
  return run(async () => {
    const user = await requireUser();
    if (!user.tools.voice) throw new AppError("FORBIDDEN", "Tài khoản của bạn chưa được cấp quyền dùng tool Giọng nói");
    const input = parseInput(usageSchema, raw);
    await audit(user.id, `voice.${input.kind}`, "Voice", null, { engine: input.engine, characters: input.characters, seconds: input.seconds });
  });
}
