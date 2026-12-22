import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { LotteryTool } from "@/modules/lookup/LotteryTool";

const { title, description } = calculator("/tinh/xo-so");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <LotteryTool />
    </CalculatorPage>
  );
}
