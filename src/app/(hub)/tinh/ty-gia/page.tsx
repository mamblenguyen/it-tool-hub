import type { Metadata } from "next";
import { CalculatorPage, CALCULATORS } from "@/modules/calculators/CalculatorPage";
import { CurrencyConverter } from "@/modules/calculators/CurrencyConverter";

const { title, description } = CALCULATORS[5];
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <CurrencyConverter />
    </CalculatorPage>
  );
}
