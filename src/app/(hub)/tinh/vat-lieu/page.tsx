import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { MaterialCalculator } from "@/modules/calculators/HouseholdTools";

const { title, description } = calculator("/tinh/vat-lieu");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <MaterialCalculator />
    </CalculatorPage>
  );
}
