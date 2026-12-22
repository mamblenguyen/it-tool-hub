import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { TimerTool } from "@/modules/calculators/TimerTool";

const { title, description } = calculator("/tinh/dem-gio");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <TimerTool />
    </CalculatorPage>
  );
}
