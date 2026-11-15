import type { Metadata } from "next";
import { EncoderStudio } from "@/modules/dev-studio/components/EncoderStudio";

export const metadata: Metadata = {
  title: "Base64, URL & Chuyển đổi ký tự",
};

export default function EncoderPage() {
  return <EncoderStudio />;
}
