import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { MarketTool } from "@/modules/lookup/MarketTool";

const { title, description } = calculator("/tinh/gia-hom-nay");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <MarketTool />
    </CalculatorPage>
  );
}
