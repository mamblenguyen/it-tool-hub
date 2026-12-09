import type { Metadata } from "next";
import { CalculatorPage, CALCULATORS } from "@/modules/calculators/CalculatorPage";
import { UnitConverter } from "@/modules/calculators/LifeTools";

const { title, description } = CALCULATORS[8];
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <UnitConverter />
    </CalculatorPage>
  );
}
