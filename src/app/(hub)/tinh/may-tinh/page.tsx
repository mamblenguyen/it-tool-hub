import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { ScientificCalculator } from "@/modules/calculators/ScientificCalculator";

const { title, description } = calculator("/tinh/may-tinh");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <ScientificCalculator />
    </CalculatorPage>
  );
}
