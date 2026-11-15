import type { Metadata } from "next";
import { RegexStudio } from "@/modules/dev-studio/components/RegexStudio";

export const metadata: Metadata = {
  title: "Regex Tester & Analyzer",
};

export default function RegexPage() {
  return <RegexStudio />;
}
