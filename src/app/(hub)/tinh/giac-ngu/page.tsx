import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { SleepCalculator } from "@/modules/calculators/WellnessTools";

const { title, description } = calculator("/tinh/giac-ngu");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <SleepCalculator />
    </CalculatorPage>
  );
}
