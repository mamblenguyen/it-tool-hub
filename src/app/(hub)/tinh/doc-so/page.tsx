import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { NumberToWords } from "@/modules/calculators/MoneyExtraTools";

const { title, description } = calculator("/tinh/doc-so");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <NumberToWords />
    </CalculatorPage>
  );
}
