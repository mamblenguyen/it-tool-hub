import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { EnergyCalculator } from "@/modules/calculators/WellnessTools";

const { title, description } = calculator("/tinh/calo");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <EnergyCalculator />
    </CalculatorPage>
  );
}
