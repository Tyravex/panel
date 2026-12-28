import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SYSTEM_ALERT_EVENTS,
  type AlertManagementConfiguration,
  type AlertSimulationResult,
  type SystemAlertEvent,
} from "@shared/types";
import { formStyles } from "@/shared/ui/form/styles";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { alertManagementApi } from "../api/alertManagement.api";
import { alertEventField } from "../lib/alertRuleDefaults";
export function AlertSimulation({
  value,
  disabled,
}: {
  value: AlertManagementConfiguration;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const tr = (key: string, values?: Record<string, unknown>) =>
    t(`adminSettings.alertManagement.${key}`, values);
  const [event, setEvent] = useState<SystemAlertEvent>("nodeOffline"),
    [resourceId, setResourceId] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const [result, setResult] = useState<{
    signature: string;
    value: AlertSimulationResult;
  } | null>(null);
  const request = useRef<AbortController | null>(null);
  const user = useAuthStore((state) => state.user?.id),
    session = useAuthStore((state) => state.sessionVersion);
  const signature = JSON.stringify({ value, event, resourceId, user, session });
  useEffect(() => () => request.current?.abort(), [user, session, signature]);
  async function simulate() {
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    setBusy(true);
    setError(false);
    try {
      const response = await alertManagementApi.simulate(
        event,
        resourceId,
        value,
        controller.signal,
      );
      const state = useAuthStore.getState();
      if (
        !controller.signal.aborted &&
        state.user?.id === user &&
        state.sessionVersion === session
      )
        setResult({ signature, value: response });
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  const current = result?.signature === signature ? result.value : null;
  return (
    <section className="space-y-3 rounded-xl border border-border-subtle p-3">
      <h3 className="font-semibold text-sm">{tr("simulation")}</h3>
      <p className="text-xs leading-5 text-text-secondary">
        {tr("simulationHelp")}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs">
          <span>{tr("rule")}</span>
          <select
            className={formStyles.input}
            value={event}
            onChange={(input) =>
              setEvent(input.target.value as SystemAlertEvent)
            }
          >
            {SYSTEM_ALERT_EVENTS.map((id) => (
              <option key={id} value={id}>
                {t(`adminSettings.configuration.fields.${alertEventField[id]}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span>{tr("resourceId")}</span>
          <input
            maxLength={100}
            className={formStyles.input}
            value={resourceId}
            onChange={(input) => setResourceId(input.target.value)}
          />
        </label>
      </div>
      <button
        type="button"
        className={formStyles.secondary}
        disabled={
          disabled || busy || !/^[A-Za-z0-9._:-]{1,100}$/.test(resourceId)
        }
        onClick={() => void simulate()}
      >
        {tr(busy ? "simulating" : "simulate")}
      </button>
      {error && (
        <p role="alert" className="text-xs text-status-danger">
          {tr("simulationFailed")}
        </p>
      )}
      {current && (
        <div className="space-y-2 text-xs">
          <p
            className={
              current.matched ? "text-status-success" : "text-status-warning"
            }
          >
            {tr(current.matched ? "simulationMatched" : "configuredPaused")} ·{" "}
            {tr("selectedRecipients", { count: current.selected })}
          </p>
          {current.limited && (
            <p className="text-status-warning">
              {tr("simulationLimited", { count: current.limit })}
            </p>
          )}
          <div className="max-h-60 overflow-y-auto divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {current.results.map((row) => (
              <div key={row.userId} className="flex flex-wrap gap-2 p-2">
                <span>{row.username ?? `#${row.userId}`}</span>
                <span
                  className={
                    row.selected ? "text-status-success" : "text-text-secondary"
                  }
                >
                  {tr(`decision.${row.reason}`)}
                </span>
                {row.delivery && (
                  <span className="text-text-secondary">
                    {Object.entries(row.delivery.channels)
                      .filter(([, enabled]) => enabled)
                      .map(([channel]) =>
                        t(
                          `userSettings.notificationPreferences.channels.${channel}`,
                        ),
                      )
                      .join(" · ")}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
