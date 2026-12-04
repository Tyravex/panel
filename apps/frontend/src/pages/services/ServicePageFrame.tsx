import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { ServiceWorkspacePageShell } from "@/features/services/workspace/layout/ServiceWorkspacePageShell";
import type { ServiceSection } from "@/features/services/workspace/service-workspace.types";
export function ServicePageFrame({
  section,
  children,
}: {
  section: ServiceSection;
  children: ReactNode;
}) {
  const { id = "" } = useParams();
  return (
    <ServiceWorkspacePageShell id={id} section={section}>
      {children}
    </ServiceWorkspacePageShell>
  );
}
