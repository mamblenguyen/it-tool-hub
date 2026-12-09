import type { Metadata } from "next";
import { CalculatorPage, CALCULATORS } from "@/modules/calculators/CalculatorPage";
import { PercentCalculator } from "@/modules/calculators/MoneyTools";

const { title, description } = CALCULATORS[4];
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <PercentCalculator />
    </CalculatorPage>
  );
}
