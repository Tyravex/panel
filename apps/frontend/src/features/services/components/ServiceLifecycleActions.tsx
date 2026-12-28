import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import {
  adminServicesApi,
  type AdminServiceJob,
} from "../api/adminServicesApi";
import { getServiceErrorMessage } from "../lib/serviceForm";
import { ServicePowerButtons } from "../lifecycle/components/ServicePowerButtons";
import {
  servicePowerState,
  type ServicePowerOperation,
} from "../lifecycle/lib/servicePowerState";
import { useServiceRuntime } from "../workspace/hooks/useServiceRuntime";
import { useRuntimeFreshness } from "../workspace/hooks/useRuntimeFreshness";

export const ServiceLifecycleActions = ({
  serviceId,
  installed,
  active,
  operation,
  onQueued,
}: {
  serviceId: string;
  installed: boolean;
  active: boolean;
  onQueued: (job: AdminServiceJob) => void;
  operation?: ServicePowerOperation | null;
}) => {
  const { t } = useTranslation();
  const allowed = useAuthStore(
    (state) => !!state.user?.permissions?.includes("service:manage:any"),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const runtime = useServiceRuntime(serviceId, installed && allowed, true);
  const fresh = useRuntimeFreshness(runtime.dataUpdatedAt);
  const running =
    runtime.isSuccess && !runtime.isError && fresh
      ? runtime.data.running
      : undefined;
  const state = servicePowerState(running, operation);
  const previousActive = useRef(active);
  const { refetch } = runtime;
  useEffect(() => {
    const finished = previousActive.current && !active;
    previousActive.current = active;
    if (finished && installed && allowed) void refetch();
  }, [active, installed, allowed, refetch]);
  if (!installed || !allowed) return null;
  const run = async (action: "start" | "stop" | "restart") => {
    if (busy || active) return;
    setBusy(true);
    setError("");
    try {
      onQueued(await adminServicesApi.lifecycle(serviceId, action));
    } catch (reason) {
      setError(
        getServiceErrorMessage(reason, t("adminServices.unexpectedError")),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      {error && <p role="alert">{error}</p>}
      <ServicePowerButtons
        state={state}
        isDisabled={(action) =>
          busy ||
          active ||
          (action === "START" && running === true) ||
          ((action === "STOP" || action === "RESTART") && running === false)
        }
        onAction={(action) => {
          if (action !== "KILL")
            void run(action.toLowerCase() as "start" | "stop" | "restart");
        }}
      />
    </div>
  );
};
