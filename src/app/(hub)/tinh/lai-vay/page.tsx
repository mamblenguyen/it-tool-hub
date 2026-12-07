import type { Metadata } from "next";
import { CalculatorPage, CALCULATORS } from "@/modules/calculators/CalculatorPage";
import { LoanCalculator } from "@/modules/calculators/Calculators";

const { title, description } = CALCULATORS[1];
export const metadata: Metadata = { title, description };

export default function LoanPage() {
  return (
    <CalculatorPage title={title} description={description}>
      <LoanCalculator />
    </CalculatorPage>
  );
}
