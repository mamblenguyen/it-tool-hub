import { requireToolPage } from "@/core/auth/session";
import { configNumber, configString, getToolConfig } from "@/core/tool-settings";
import { getUserToolData } from "@/core/user-data";
import { SpeedTypingGame } from "@/modules/speed-typing/SpeedTypingGame";

const LANGUAGE = { vietnamese: "vi", english: "en", code: "code" } as const;

export default async function SpeedTypingPage() {
  const { user } = await requireToolPage("speed-typing", "/speed-typing");
  const [config, saved] = await Promise.all([getToolConfig("speed-typing"), getUserToolData(user.id, "speed-typing", "progress")]);
  const mode = configString(config, "SPEED_TYPING_DEFAULT_MODE") as keyof typeof LANGUAGE;
  return <SpeedTypingGame userId={user.id} saved={saved} maxHistory={configNumber(config, "SPEED_TYPING_MAX_HISTORY")} defaultLanguage={LANGUAGE[mode] ?? "vi"} />;
}
