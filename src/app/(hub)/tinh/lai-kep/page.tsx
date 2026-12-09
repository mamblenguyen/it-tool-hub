import type { Metadata } from "next";
import { CalculatorPage, CALCULATORS } from "@/modules/calculators/CalculatorPage";
import { CompoundCalculator } from "@/modules/calculators/MoneyTools";

const { title, description } = CALCULATORS[3];
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <CompoundCalculator />
    </CalculatorPage>
  );
}
