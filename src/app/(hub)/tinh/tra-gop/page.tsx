import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { InstallmentCalculator } from "@/modules/calculators/MoneyExtraTools";

const { title, description } = calculator("/tinh/tra-gop");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <InstallmentCalculator />
    </CalculatorPage>
  );
}
