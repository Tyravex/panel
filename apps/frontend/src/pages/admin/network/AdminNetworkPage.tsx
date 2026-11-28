import { AdminNetwork } from "@/features/admin-network/AdminNetwork";
import type { NetworkView } from "@/features/admin-network/config/networkNavigation";

export function AdminNetworkPage({
  view = "addresses",
}: {
  view?: NetworkView;
}) {
  return <AdminNetwork view={view} />;
}
