import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { NotificationIncidentState } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { formStyles } from "@/shared/ui/form/styles";
import { notificationIncidentsApi } from "../api/incidents.api";
export function IncidentAcknowledgement({
  incident,
}: {
  incident: NotificationIncidentState;
}) {
  const { t } = useTranslation(),
    tr = (key: string, values?: Record<string, unknown>) =>
      t(`adminSettings.alertManagement.${key}`, values);
  const permissions = useAuthStore((state) => state.user?.permissions ?? []);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [note, setNote] = useState("");
  async function save() {
    if (busy) return;
    const identity = useAuthStore.getState();
    const isCurrent = () =>
      useAuthStore.getState().user?.id === identity.user?.id &&
      useAuthStore.getState().sessionVersion === identity.sessionVersion;
    setBusy(true);
    setError(false);
    try {
      await notificationIncidentsApi.acknowledge(
        incident.id,
        !incident.acknowledgedAt,
        incident.acknowledgementVersion,
        note,
      );
      if (!isCurrent()) return;
      setNote("");
      window.dispatchEvent(new Event("tyravex:notification-refresh"));
    } catch {
      if (isCurrent()) setError(true);
    } finally {
      if (isCurrent()) setBusy(false);
    }
  }
  const canManage =
    permissions.includes("system:manage") &&
    permissions.includes("system:read");
  return (
    <section className="space-y-2 rounded-lg border border-border-subtle p-2">
      <p
        className={
          incident.active ? "text-status-warning" : "text-status-success"
        }
      >
        {tr(
          !incident.active
            ? "resolved"
            : incident.acknowledgedAt
              ? "acknowledged"
              : "active",
        )}
      </p>
      <p className="text-[11px] text-text-secondary">
        {tr("acknowledgementHelp")}
      </p>
      {incident.acknowledgementNote && <p>{incident.acknowledgementNote}</p>}
      {incident.active && canManage && (
        <>
          <label className="block space-y-1">
            <span>{tr("acknowledgementNote")}</span>
            <input
              className={formStyles.input}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={busy}
            />
          </label>
          <button
            type="button"
            className={formStyles.secondary}
            disabled={busy}
            onClick={() => void save()}
          >
            {tr(
              incident.acknowledgedAt
                ? "releaseAcknowledgement"
                : "acknowledge",
            )}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="text-status-danger">
          {tr("changedOrForbidden")}
        </p>
      )}
    </section>
  );
}
