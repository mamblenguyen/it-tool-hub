import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { TimeZoneConverter } from "@/modules/calculators/WorkTools";

const { title, description } = calculator("/tinh/mui-gio");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <TimeZoneConverter />
    </CalculatorPage>
  );
}
