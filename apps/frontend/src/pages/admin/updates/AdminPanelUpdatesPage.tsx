import { PanelUpdateWorkspace } from "@/features/admin-updates/PanelUpdateWorkspace";
import type { UpdateView } from "@/features/admin-updates/config/navigation";
export function AdminPanelUpdatesPage({
  view = "overview",
}: {
  view?: UpdateView;
}) {
  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-5 p-4 sm:p-6">
      <PanelUpdateWorkspace view={view} />
    </div>
  );
}
