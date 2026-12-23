import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { HolidayPlanner } from "@/modules/calculators/HolidayPlanner";

const { title, description } = calculator("/tinh/nghi-le");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <HolidayPlanner />
    </CalculatorPage>
  );
}
