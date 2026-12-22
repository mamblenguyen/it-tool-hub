import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { PowerTool } from "@/modules/lookup/PowerTool";

const { title, description } = calculator("/tinh/lich-cat-dien");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <PowerTool />
    </CalculatorPage>
  );
}
