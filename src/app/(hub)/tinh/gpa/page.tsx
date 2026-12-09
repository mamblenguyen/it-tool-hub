import type { Metadata } from "next";
import { CalculatorPage, CALCULATORS } from "@/modules/calculators/CalculatorPage";
import { GpaCalculator } from "@/modules/calculators/GpaCalculator";

const { title, description } = CALCULATORS[9];
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <GpaCalculator />
    </CalculatorPage>
  );
}
