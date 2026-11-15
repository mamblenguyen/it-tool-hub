import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
import { getUserToolData } from "@/core/user-data";
import { PromptBuilder } from "@/modules/ai-image-studio/components/PromptBuilder";

export const metadata: Metadata = { title: "Prompt Builder" };

export default async function Page() {
  const { user } = await requireToolPage("ai-image-studio", "/ai-image-studio/prompt-builder");
  const saved = await getUserToolData(user.id, "ai-image-studio", "prompts");
  return <PromptBuilder userId={user.id} saved={saved} />;
}
