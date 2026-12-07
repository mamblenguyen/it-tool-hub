import type { Metadata } from "next";
import { CalculatorPage, CALCULATORS } from "@/modules/calculators/CalculatorPage";
import { PowerCalculator } from "@/modules/calculators/Calculators";

const { title, description } = CALCULATORS[2];
export const metadata: Metadata = { title, description };

export default function PowerPage() {
  return (
    <CalculatorPage title={title} description={description}>
      <PowerCalculator />
    </CalculatorPage>
  );
}
