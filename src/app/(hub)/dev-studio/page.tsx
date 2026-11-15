import type { Metadata } from "next";
import { FormatterStudio } from "@/modules/dev-studio/components/FormatterStudio";

export const metadata: Metadata = {
  title: "Format & Chuyển đổi dữ liệu",
};

export default function DevStudioPage() {
  return <FormatterStudio />;
}
