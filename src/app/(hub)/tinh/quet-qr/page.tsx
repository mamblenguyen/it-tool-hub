import type { Metadata } from "next";
import { CalculatorPage } from "@/modules/calculators/CalculatorPage";
import { calculator } from "@/modules/calculators/catalog";
import { QrScanner } from "@/modules/calculators/QrScanner";

const { title, description } = calculator("/tinh/quet-qr");
export const metadata: Metadata = { title, description };

export default function Page() {
  return (
    <CalculatorPage title={title} description={description}>
      <QrScanner />
    </CalculatorPage>
  );
}
