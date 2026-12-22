import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { FinesTool } from "@/modules/lookup/FinesTool";

const { title, description } = calculator("/tinh/phat-giao-thong");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <FinesTool />
    </CalculatorPage>
  );
}
