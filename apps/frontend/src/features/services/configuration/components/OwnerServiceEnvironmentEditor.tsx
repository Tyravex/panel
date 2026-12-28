import { useAuthStore } from "@/shared/session/model/auth.store";
import { ServiceEnvironmentForm } from "../../environment/ServiceEnvironmentForm";
import { ownerServiceEnvironmentApi } from "../../api/serviceEnvironmentApi";
import { useServicePermission } from "../../access/ServiceAccessContext";

export const OwnerServiceEnvironmentEditor = ({
  serviceId,
  disabled,
  onSaved,
  onEditingChange,
}: {
  serviceId: string;
  disabled: boolean;
  onSaved: () => Promise<unknown>;
  onEditingChange?: (blocked: boolean) => void;
}) => {
  const actorId = useAuthStore((state) => state.user?.id);
  const canManage = useServicePermission("service:environment:manage");
  return (
    <ServiceEnvironmentForm
      key={`${serviceId}:${actorId}`}
      serviceId={serviceId}
      api={ownerServiceEnvironmentApi}
      disabled={disabled || !canManage}
      onSaved={onSaved}
      onEditingChange={onEditingChange}
    />
  );
};
