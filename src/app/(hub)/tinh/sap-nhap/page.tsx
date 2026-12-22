import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { WardTool } from "@/modules/lookup/WardTool";

const { title, description } = calculator("/tinh/sap-nhap");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <WardTool />
    </CalculatorPage>
  );
}
