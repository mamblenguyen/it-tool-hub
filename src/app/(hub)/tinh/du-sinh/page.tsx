import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { PregnancyCalculator } from "@/modules/calculators/WellnessTools";

const { title, description } = calculator("/tinh/du-sinh");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <PregnancyCalculator />
    </CalculatorPage>
  );
}
