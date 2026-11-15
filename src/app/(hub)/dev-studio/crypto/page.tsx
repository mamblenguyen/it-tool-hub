import type { Metadata } from "next";
import { CryptoStudio } from "@/modules/dev-studio/components/CryptoStudio";

export const metadata: Metadata = {
  title: "Hash & Crypto Studio",
};

export default function CryptoPage() {
  return <CryptoStudio />;
}
