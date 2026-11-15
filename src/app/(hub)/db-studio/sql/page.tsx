import { redirect } from "next/navigation";

export default function SqlRedirect() {
  redirect("/db-studio#sql-formatter");
}
