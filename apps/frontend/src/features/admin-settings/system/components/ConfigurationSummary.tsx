import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Archive,
  Bell,
  Eye,
  Mail,
  Pencil,
  ShieldCheck,
  Wrench,
  Clock,
  SlidersHorizontal,
  Download,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  activeMaintenance,
  CONFIGURATION_PERMISSIONS,
  type ConfigurationSection,
  type MaintenanceSettings,
} from "@shared/types";
import { SettingsSummaryCard } from "../../components/SettingsSummaryCard";
import {
  configurationEditPath,
  type SecurityView,
} from "../config/configurationViews";
import { systemOperationsPath } from "../../config/settingsNavigation";
import { useConfiguration } from "../hooks/useConfiguration";
import { ConfigurationActivation } from "./ConfigurationActivation";

const icons = {
  updates: Download,
  maintenance: Wrench,
  security: ShieldCheck,
  mail: Mail,
  backups: Archive,
  alerts: Bell,
  operations: Clock,
  resources: SlidersHorizontal,
};
export function ConfigurationSummary({
  section,
  permissions,
  sessionKey,
  view,
  operationsLink = false,
}: {
  section: ConfigurationSection;
  permissions: readonly string[];
  sessionKey: string;
  view?: SecurityView;
  operationsLink?: boolean;
}) {
  const { t, i18n } = useTranslation(),
    query = useConfiguration(section, sessionKey);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (section !== "maintenance") return;
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [section]);
  const data = query.data,
    value = data?.value as unknown as Record<string, unknown> | undefined;
  const canManage = permissions.includes(
    CONFIGURATION_PERMISSIONS[section].manage,
  );
  const title = view
    ? t(`adminSettings.overview.security.${view}.title`)
    : t(`adminSettings.configuration.sections.${section}`);
  const description = view
    ? t(`adminSettings.overview.security.${view}.description`)
    : t(`adminSettings.configuration.descriptions.${section}`);
  const rows: { label: string; value: string }[] = [];
  const flag = (raw: unknown) =>
    t(
      raw === true
        ? "adminSettings.overview.enabled"
        : "adminSettings.overview.disabled",
    );
  const row = (field: string, display: unknown) =>
    rows.push({
      label: t(`adminSettings.configuration.fields.${field}`),
      value: String(display),
    });
  let status: string | undefined,
    tone: "positive" | "negative" | "neutral" | "warning" = "neutral";
  if (value) {
    const enabled =
      section === "security"
        ? view === "mfa"
          ? value.mfaEnabled === true
          : true
        : value.enabled === true;
    status = flag(enabled);
    tone = enabled ? "positive" : "negative";
    if (section === "maintenance") {
      const active = activeMaintenance(data!.value as MaintenanceSettings, now);
      status = t(
        `adminSettings.overview.maintenance.${value.mode === "off" ? "off" : active ? "active" : value.startsAt && Date.parse(String(value.startsAt)) > now ? "scheduled" : "finished"}`,
      );
      tone = value.mode === "off" ? "negative" : active ? "warning" : "neutral";
      row("mode", t(`adminSettings.configuration.modes.${String(value.mode)}`));
      for (const field of ["startsAt", "endsAt"])
        row(
          field,
          value[field]
            ? new Date(String(value[field])).toLocaleString(i18n.language)
            : t("adminSettings.overview.notSet"),
        );
    } else if (section === "security") {
      if (view === "mfa") {
        status = t(
          enabled
            ? "adminSettings.overview.mfaEnrollmentEnabled"
            : "adminSettings.overview.mfaEnrollmentDisabled",
        );
        row("mfaEnabled", flag(value.mfaEnabled));
        row("requireAdminMfa", flag(value.requireAdminMfa));
        row("mfaGraceHours", value.mfaGraceHours);
      } else if (view === "sessions") {
        tone = "neutral";
        status = t(
          value.maxIdleMinutes === null
            ? "adminSettings.overview.userPreference"
            : "adminSettings.overview.globalPolicy",
        );
        row(
          "maxIdleMinutes",
          value.maxIdleMinutes === null
            ? t("adminSettings.overview.userPreference")
            : t("adminSettings.overview.minutes", {
                count: Number(value.maxIdleMinutes),
              }),
        );
        row(
          "maxConcurrentSessions",
          value.maxConcurrentSessions ?? t("adminSettings.overview.unlimited"),
        );
        row("absoluteLifetimeHours", value.absoluteLifetimeHours);
      } else if (view === "accounts") {
        status = flag(value.requireVerifiedEmailForInstall);
        tone = value.requireVerifiedEmailForInstall ? "positive" : "negative";
        row(
          "requireVerifiedEmailForInstall",
          flag(value.requireVerifiedEmailForInstall),
        );
      } else {
        status = t("adminSettings.overview.alwaysActive");
        row("loginIpLimit", value.loginIpLimit);
        row("loginAccountLimit", value.loginAccountLimit);
        row(
          "loginWindowMinutes",
          t("adminSettings.overview.minutes", {
            count: Number(value.loginWindowMinutes),
          }),
        );
      }
    } else if (section === "mail") {
      row("host", value.host || t("adminSettings.overview.notSet"));
      row("port", value.port);
      row("from", value.from || t("adminSettings.overview.notSet"));
    } else if (section === "backups") {
      status = t(
        enabled
          ? "adminSettings.overview.scheduleEnabled"
          : "adminSettings.overview.scheduleDisabled",
      );
      row("hourUtc", `${String(value.hourUtc).padStart(2, "0")}:00 UTC`);
      row("retentionCount", value.retentionCount);
      row("manualRetentionCount", value.manualRetentionCount);
      row(
        "storageLimitMb",
        value.storageLimitMb === null
          ? t("adminSettings.overview.unlimited")
          : `${value.storageLimitMb} MiB`,
      );
      row("includeAssets", flag(value.includeAssets));
    } else if (section === "operations") {
      tone = Number(value.historyRetentionDays) > 0 ? "positive" : "negative";
      status =
        Number(value.historyRetentionDays) > 0
          ? t("adminSettings.overview.enabled")
          : t("adminSettings.overview.disabled");
      row("historyRetentionDays", value.historyRetentionDays);
    } else if (section === "resources") {
      status = undefined;
      row("presets", Array.isArray(value.presets) ? value.presets.length : 0);
    } else {
      row(
        "offlineMinutes",
        t("adminSettings.overview.minutes", {
          count: Number(value.offlineMinutes),
        }),
      );
      row("jobFailures", flag(value.jobFailures));
      row("backupFailures", flag(value.backupFailures));
      row("smtpFailures", flag(value.smtpFailures));
      row("minFreeDiskPercent", `${value.minFreeDiskPercent}%`);
      row("certificateWarningDays", value.certificateWarningDays);
      row(
        "backupStorageWarningPercent",
        `${value.backupStorageWarningPercent}%`,
      );
    }
  }
  const ActionIcon = canManage ? Pencil : Eye;
  const actions = data && (
    <>
      <Link
        to={configurationEditPath(section, view)}
        className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/20"
      >
        <ActionIcon size={16} aria-hidden="true" />
        {t(
          canManage
            ? "adminSettings.overview.edit"
            : "adminSettings.overview.details",
        )}
      </Link>
      {canManage && (
        <ConfigurationActivation
          record={data}
          sessionKey={sessionKey}
          view={view}
        />
      )}
      {operationsLink && (
        <Link
          to={`${systemOperationsPath}?view=${section}`}
          className="rounded-lg px-2 py-2 text-sm text-primary underline"
        >
          {t("adminSettings.overview.operations")}
        </Link>
      )}
    </>
  );
  return (
    <SettingsSummaryCard
      title={title}
      description={description}
      icon={icons[section]}
      status={status}
      tone={tone}
      actions={actions}
    >
      {query.isPending ? (
        <p role="status">{t("common.loading")}</p>
      ) : query.isError ? (
        <div role="alert" className="space-y-2 text-status-danger">
          <p>{t("adminSettings.configuration.error")}</p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="text-primary underline"
          >
            {t("common.refresh")}
          </button>
        </div>
      ) : (
        <dl className="space-y-3">
          {rows.map((item) => (
            <div
              key={item.label}
              className="flex flex-wrap justify-between gap-x-4 gap-y-1"
            >
              <dt className="text-text-secondary">{item.label}</dt>
              <dd className="min-w-0 break-all font-medium">{item.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </SettingsSummaryCard>
  );
}
