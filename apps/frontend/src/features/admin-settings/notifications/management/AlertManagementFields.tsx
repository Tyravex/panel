import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  defaultAlertManagement,
  emptyAlertRecipients,
  type AlertSettings,
  type SystemAlertEvent,
} from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { ConfigurationFieldRenderer } from "../../system/components/ConfigurationEditor";
import { ConfigurationFields } from "../../system/components/ConfigurationFields";
import { formStyles } from "@/shared/ui/form/styles";
import { AlertOverview } from "./components/AlertOverview";
import { alertManagementApi } from "./api/alertManagement.api";
import { AlertRulesEditor } from "./components/AlertRulesEditor";
import { AlertRecipientEditor } from "./components/AlertRecipientEditor";
import { AlertRecipientGroups } from "./components/AlertRecipientGroups";
import { AlertRoleMatrix } from "./components/AlertRoleMatrix";
import { AlertChannelMatrix } from "./components/AlertChannelMatrix";
import { AlertEscalationSettings } from "./components/AlertEscalationSettings";
import { AlertSilences } from "./components/AlertSilences";
import { AlertIncidentHistory } from "./components/AlertIncidentHistory";
import { AlertSimulation } from "./components/AlertSimulation";
import { AlertDeliveryHistory } from "./components/AlertDeliveryHistory";
export const AlertManagementFields: ConfigurationFieldRenderer = ({
  value,
  disabled,
  onChange,
}) => {
  const { t } = useTranslation();
  const tr = (key: string, values?: Record<string, unknown>) =>
    t(`adminSettings.alertManagement.${key}`, values);
  const [tab, setTab] = useState("overview");
  const [selectedRule, setSelectedRule] = useState<SystemAlertEvent | null>(
    null,
  );
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const identity = `${user?.id}:${session}`;
  const state = useQuery({
    queryKey: ["alert-management-state", identity],
    queryFn: ({ signal }) => alertManagementApi.state(signal),
    retry: false,
    refetchInterval: 30000,
    gcTime: 0,
  });
  const directory = useQuery({
    queryKey: ["alert-management-directory", identity],
    queryFn: ({ signal }) => alertManagementApi.directory(signal),
    retry: false,
    gcTime: 0,
    enabled: tab === "rules" || tab === "recipients" || tab === "escalation",
  });
  const settings = value as unknown as AlertSettings,
    management = settings.management ?? defaultAlertManagement();
  const update = (next: typeof management) => onChange("management", next);
  return (
    <div className="min-w-0 space-y-4">
      <nav
        aria-label={tr("navigation")}
        className="flex flex-wrap gap-1 border-b border-border-subtle pb-2"
      >
        {[
          "overview",
          "rules",
          "recipients",
          "channels",
          "escalation",
          "history",
        ].map((id) => (
          <button
            type="button"
            key={id}
            aria-pressed={tab === id}
            className={`rounded-lg px-3 py-2 text-xs ${tab === id ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-white/5"}`}
            onClick={() => setTab(id)}
          >
            {tr(`tabs.${id}`)}
          </button>
        ))}
      </nav>
      {state.isError && (
        <p role="alert" className="text-xs text-status-warning">
          {tr("stateUnavailable")}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => void state.refetch()}
          >
            {t("common.refresh")}
          </button>
        </p>
      )}
      {tab === "overview" && (
        <AlertOverview
          settings={settings}
          state={state.data}
          disabled={disabled}
          onChange={onChange}
          onConfigure={(event) => {
            setSelectedRule(event);
            setTab("rules");
          }}
        />
      )}
      {tab === "rules" && (
        <>
          <AlertRulesEditor
            key={selectedRule ?? "all"}
            initialSelectedEvent={selectedRule}
            value={settings}
            management={management}
            directory={directory.data}
            disabled={disabled}
            onChange={onChange}
            onManagementChange={update}
          />
          <AlertSimulation value={management} disabled={disabled} />
        </>
      )}
      {tab === "recipients" && (
        <>
          <p className="text-xs text-text-secondary">
            {tr("recipientInheritance")}
          </p>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              className="accent-primary"
              checked={management.defaultRecipients !== null}
              disabled={disabled}
              onChange={(event) =>
                update({
                  ...management,
                  defaultRecipients: event.target.checked
                    ? emptyAlertRecipients()
                    : null,
                })
              }
            />
            {tr("customDefaultRecipients")}
          </label>
          {management.defaultRecipients ? (
            <AlertRecipientEditor
              value={management.defaultRecipients}
              groups={management.groups}
              directory={directory.data}
              disabled={disabled}
              onChange={(defaultRecipients) =>
                update({ ...management, defaultRecipients })
              }
            />
          ) : (
            <ConfigurationFields
              value={value}
              fields={["recipientPermissions"]}
              disabled={disabled}
              onChange={onChange}
            />
          )}
          <AlertRoleMatrix
            value={management}
            settings={settings}
            directory={directory.data}
            disabled={disabled}
            onChange={update}
          />
          <AlertRecipientGroups
            value={management}
            directory={directory.data}
            disabled={disabled}
            onChange={update}
          />
        </>
      )}
      {tab === "channels" && (
        <>
          <AlertChannelMatrix
            value={management.channels}
            disabled={disabled}
            onChange={(channels) => update({ ...management, channels })}
          />
          <div className="flex flex-wrap gap-2">
            <Link className={formStyles.secondary} to="/admin/settings/mail">
              {tr("smtpSettings")}
            </Link>
            <Link className={formStyles.secondary} to="/admin/plugins">
              {tr("discordIntegration")}
            </Link>
            <Link
              className={formStyles.secondary}
              to="/admin/account/notifications"
            >
              {tr("personalPreferences")}
            </Link>
          </div>
        </>
      )}
      {tab === "escalation" && (
        <>
          <AlertEscalationSettings
            value={settings}
            management={management}
            directory={directory.data}
            disabled={disabled}
            onChange={update}
          />
          <AlertSilences
            value={management}
            disabled={disabled}
            onChange={update}
          />
        </>
      )}
      {tab === "history" && (
        <>
          <AlertIncidentHistory
            value={state.data}
            canManage={!disabled}
            onChange={() => void state.refetch()}
          />
          <AlertDeliveryHistory />
          <fieldset
            disabled={disabled}
            className="space-y-3 rounded-xl border border-border-subtle p-3"
          >
            <legend className="px-1 text-sm font-medium">
              {tr("retention")}
            </legend>
            <p className="text-xs text-text-secondary">{tr("retentionHelp")}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                ["notificationDays", "incidentDays", "deliveryDays"] as const
              ).map((field) => (
                <label key={field} className="space-y-1 text-xs">
                  <span>{tr(field)}</span>
                  <input
                    type="number"
                    min={0}
                    max={3650}
                    className={formStyles.input}
                    value={management.retention?.[field] ?? 0}
                    onChange={(event) =>
                      update({
                        ...management,
                        retention: {
                          notificationDays: 0,
                          incidentDays: 0,
                          deliveryDays: 0,
                          ...management.retention,
                          [field]: event.target.valueAsNumber,
                        },
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Link className={formStyles.secondary} to="/admin/notifications">
              {tr("notificationHistory")}
            </Link>
            <Link
              className={formStyles.secondary}
              to="/admin/operations?kind=NOTIFICATION_EMAIL"
            >
              {tr("deliveryHistory")}
            </Link>
            <Link className={formStyles.secondary} to="/admin/audit">
              {tr("configurationAudit")}
            </Link>
          </div>
        </>
      )}
    </div>
  );
};
