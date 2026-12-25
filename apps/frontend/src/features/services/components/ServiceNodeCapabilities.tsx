import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { nodesApi } from "@/features/nodes/api/nodesApi";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";

export const ServiceNodeCapabilities = ({ nodeId }: { nodeId: string }) => {
  const { t } = useTranslation();

  const [state, setState] = useScopedState<{
    connected: boolean;
    capabilities: string[];
  } | null>([nodeId], null);
  const [error, setError] = useScopedState([nodeId], "");
  useEffect(() => {
    const controller = new AbortController();
    if (nodeId)
      void nodesApi
        .capabilities(nodeId, controller.signal)
        .then((value) => {
          if (!controller.signal.aborted) setState(value);
        })
        .catch((reason) => {
          if (!controller.signal.aborted) setError(getApiErrorMessage(reason));
        });
    return () => controller.abort();
  }, [nodeId, setError, setState]);
  if (!nodeId) return null;
  const requirements = [
    ["service.install.v2", "installer"],
    ["service.environment.secure.v1", "secrets"],
    ["service.disk-monitor.v1", "disk"],
    ["service.environment-only.v1", "environmentOnly"],
  ] as const;
  return (
    <section className="space-y-2 rounded-xl border border-border-subtle p-4 md:col-span-2">
      <h3 className="font-semibold">
        {t("adminServices.nodeCapabilities.title")}
      </h3>
      {error && <p role="alert">{error}</p>}
      {!state && !error && <p role="status">{t("common.loading")}</p>}
      {state && (
        <>
          <p>
            {t(
              state.connected
                ? "adminServices.nodeCapabilities.online"
                : "adminServices.nodeCapabilities.offline",
            )}
          </p>
          {requirements.map(([capability, label]) => (
            <p
              key={capability}
              className={
                state.capabilities.includes(capability)
                  ? "text-emerald-300"
                  : "text-amber-300"
              }
            >
              {t(`adminServices.nodeCapabilities.${label}`)}:{" "}
              {t(
                state.capabilities.includes(capability)
                  ? "adminServices.nodeCapabilities.available"
                  : "adminServices.nodeCapabilities.missing",
              )}
            </p>
          ))}
        </>
      )}
    </section>
  );
};
