import { useParams } from "react-router-dom";
import { ServiceOperationsPanel } from "@/features/services/operations/ServiceOperationsPanel";
export function ServiceOperationsPage({ admin = false }: { admin?: boolean }) {
  const { id = "" } = useParams();
  return <ServiceOperationsPanel id={id} admin={admin} />;
}
