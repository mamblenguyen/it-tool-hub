import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { WorkdayCalculator } from "@/modules/calculators/WorkTools";

const { title, description } = calculator("/tinh/ngay-cong");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <WorkdayCalculator />
    </CalculatorPage>
  );
}
