// Tạm (xoá ngay sau khi kiểm thử).
import { createHash, randomBytes } from "node:crypto";
import { db } from "./src/core/db";
const cmd = process.argv[2];
if (cmd === "create") {
  const u = await db.user.findFirst({ where: { active: true }, orderBy: { createdAt: "asc" }, select: { id: true } });
  const token = randomBytes(32).toString("base64url");
  await db.session.create({ data: { userId: u!.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3600_000), userAgent: "tmp-ai-studio-test" } });
  console.log(token);
} else if (cmd === "drop-old-key") {
  console.log("old admin gemini key removed:", (await db.toolSetting.deleteMany({ where: { tool: "ai-image-studio", key: "AI_STUDIO_GEMINI_API_KEY" } })).count);
} else console.log("deleted", (await db.session.deleteMany({ where: { userAgent: "tmp-ai-studio-test" } })).count);
await db.$disconnect();
