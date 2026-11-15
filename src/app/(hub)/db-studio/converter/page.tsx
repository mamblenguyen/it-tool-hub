import { redirect } from "next/navigation";

export default function ConverterRedirect() {
  redirect("/db-studio#schema-converter");
}
