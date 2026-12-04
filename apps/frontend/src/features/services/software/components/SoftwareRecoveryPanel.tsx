import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ServiceSoftwareView } from "@shared/types";
import { softwareApi } from "../api/softwareApi";
import { softwareError } from "../lib/softwareError";
export function SoftwareRecoveryPanel({
  view,
  admin = false,
}: {
  view: ServiceSoftwareView;
  admin?: boolean;
}) {
  const { t } = useTranslation(),
    client = useQueryClient(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const operation = view.active;
  if (!operation || operation.status === "EXECUTING") return null;
  return (
    <section
      role="alert"
      className="space-y-3 rounded-2xl border border-rose-400/30 bg-rose-400/5 p-5"
    >
      <h2 className="font-semibold text-rose-200">
        {t("services.software.recoveryTitle")}
      </h2>
      <p className="text-sm text-text-secondary">
        {t("services.software.recoveryHelp")}
      </p>
      {operation.errorCode && (
        <p className="text-sm text-amber-300">
          {softwareError(new Error(operation.errorCode), t)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy || !view.agentReady || !view.canManage}
          onClick={() => {
            setBusy(true);
            setError("");
            void softwareApi
              .detect(view.serviceId, admin)
              .then(() =>
                client.invalidateQueries({
                  queryKey: ["service-software", view.serviceId],
                }),
              )
              .catch((cause) => setError(softwareError(cause, t)))
              .finally(() => setBusy(false));
          }}
          className="rounded-xl border border-border-subtle px-4 py-2 text-sm disabled:opacity-40"
        >
          {t("services.software.checkResult")}
        </button>
        {operation.backupId && view.canManage && (
          <Link
            to={`${admin ? "/admin" : ""}/services/${view.serviceId}/software/change?action=RESTORE&restore=${operation.id}`}
            className="rounded-xl border border-amber-400/30 px-4 py-2 text-sm text-amber-200"
          >
            {t("services.software.restore")}
          </Link>
        )}
      </div>
      {error && <p className="text-sm text-rose-300">{error}</p>}
    </section>
  );
}
