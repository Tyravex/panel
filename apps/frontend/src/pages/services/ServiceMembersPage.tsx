import { useParams } from "react-router-dom";
import { ServiceMembers } from "@/features/services/members/ServiceMembers";
export function ServiceMembersPage() {
  const { id } = useParams();
  return (
    <div className="space-y-5">{id && <ServiceMembers serviceId={id} />}</div>
  );
}
