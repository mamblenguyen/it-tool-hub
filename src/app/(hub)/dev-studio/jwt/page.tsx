import type { Metadata } from "next";
import { JwtStudio } from "@/modules/dev-studio/components/JwtStudio";

export const metadata: Metadata = {
  title: "JWT Inspector & Verifier",
};

export default function JwtPage() {
  return <JwtStudio />;
}
