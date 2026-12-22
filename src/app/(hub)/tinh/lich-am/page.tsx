import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { LunarConverter } from "@/modules/calculators/LunarConverter";

const { title, description } = calculator("/tinh/lich-am");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <LunarConverter />
    </CalculatorPage>
  );
}
