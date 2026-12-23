import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { PlateTool } from "@/modules/lookup/PlateTool";

const { title, description } = calculator("/tinh/bien-so");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <PlateTool />
    </CalculatorPage>
  );
}
