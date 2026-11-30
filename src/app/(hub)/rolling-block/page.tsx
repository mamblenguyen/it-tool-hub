import { requireToolPage } from "@/core/auth/session";
import { RollingBlockLoader } from "@/modules/rolling-block/RollingBlockLoader";
export default async function RollingBlockPage() { const { user } = await requireToolPage("rolling-block", "/rolling-block"); return <RollingBlockLoader userId={user.id}/>; }
