import type { Metadata } from "next";
import { DbStudioUnified } from "@/modules/db-studio/components/DbStudioUnified";

export const metadata: Metadata = {
  title: "Database & Schema Studio",
};

export default function DbStudioPage() {
  return <DbStudioUnified />;
}
