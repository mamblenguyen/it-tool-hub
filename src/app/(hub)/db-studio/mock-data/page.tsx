import { redirect } from "next/navigation";

export default function MockDataRedirect() {
  redirect("/db-studio#mock-data");
}
