import type { Metadata } from "next";
import { CalculatorPage, CALCULATORS } from "@/modules/calculators/CalculatorPage";
import { EmojiPicker } from "@/modules/calculators/EmojiPicker";

const { title, description } = CALCULATORS[10];
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <EmojiPicker />
    </CalculatorPage>
  );
}
