import { notFound, redirect } from "next/navigation";
import { viewerSpace } from "@/modules/docs/auth/access";
import { resolveApiVersion } from "@/modules/docs/services/api-reference";

export default async function ApiIndex({ params }: { params: Promise<{ space: string }> }) {
  const { space } = await viewerSpace((await params).space);
  const { current } = await resolveApiVersion(space.id);
  if (!current) notFound();
  redirect(`/docs/${space.slug}/api/${current.label}`);
}
