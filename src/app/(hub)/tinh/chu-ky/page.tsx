import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { CycleCalculator } from "@/modules/calculators/WellnessTools";

const { title, description } = calculator("/tinh/chu-ky");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <CycleCalculator />
    </CalculatorPage>
  );
}
