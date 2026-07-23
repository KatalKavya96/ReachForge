import { OutboundDashboard } from "@/components/outbound-dashboard";
import { requirePageSession } from "@/lib/auth";
import { getDashboardData } from "@/lib/services/dashboard";

export const dynamic = "force-dynamic";

export default async function WorkspacePage() {
  const session = await requirePageSession("/app");
  const membership = session.user.memberships[0];
  const data = await getDashboardData(membership.workspaceId);

  return (
    <OutboundDashboard
      initialData={data}
      user={{
        name: session.user.displayName,
        email: session.user.email,
        role: session.user.role,
      }}
    />
  );
}
