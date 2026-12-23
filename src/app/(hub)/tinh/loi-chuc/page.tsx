import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { WishPicker } from "@/modules/calculators/WishPicker";

const { title, description } = calculator("/tinh/loi-chuc");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <WishPicker />
    </CalculatorPage>
  );
}
