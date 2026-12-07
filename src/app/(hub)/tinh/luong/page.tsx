import type { Metadata } from "next";
import { CalculatorPage, CALCULATORS } from "@/modules/calculators/CalculatorPage";
import { SalaryCalculator } from "@/modules/calculators/Calculators";

const { title, description } = CALCULATORS[0];
export const metadata: Metadata = { title, description };

export default function SalaryPage() {
  return (
    <CalculatorPage title={title} description={description}>
      <SalaryCalculator />
    </CalculatorPage>
  );
}
