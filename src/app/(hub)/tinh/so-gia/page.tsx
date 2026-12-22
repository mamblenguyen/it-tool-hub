import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { UnitPriceCompare } from "@/modules/calculators/MoneyExtraTools";

const { title, description } = calculator("/tinh/so-gia");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <UnitPriceCompare />
    </CalculatorPage>
  );
}
