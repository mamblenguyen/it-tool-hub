import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { TripCostCalculator } from "@/modules/calculators/HouseholdTools";

const { title, description } = calculator("/tinh/tien-xang");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <TripCostCalculator />
    </CalculatorPage>
  );
}
