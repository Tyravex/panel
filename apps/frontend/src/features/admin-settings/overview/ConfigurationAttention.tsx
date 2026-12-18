import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { ConfigurationSection } from "@shared/types";
import { useConfiguration } from "../system/hooks/useConfiguration";
import { configurationOverviewPath } from "../system/config/configurationViews";
/** Load only explicitly readable sections. Unknown/loading is never presented as a disabled feature. */
export function ConfigurationAttention({
  section,
  sessionKey,
}: {
  section: "security" | "mail" | "backups" | "alerts";
  sessionKey: string;
}) {
  const { t } = useTranslation();
  const query = useConfiguration(section, sessionKey);
  const field = section === "security" ? "mfaEnabled" : "enabled";
  const value = query.data?.value as unknown as
    Record<string, unknown> | undefined;
  const enabled = value?.[field] === true;
  return (
    <Link
      to={configurationOverviewPath(section as ConfigurationSection)}
      className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-3 text-sm hover:border-primary/40"
    >
      <span>{t(`adminSettings.workspace.attention.${section}`)}</span>
      <span
        className={
          query.isError
            ? "text-status-danger"
            : query.isPending
              ? "text-text-secondary"
              : enabled
                ? "text-status-success"
                : "text-status-warning"
        }
      >
        {t(
          query.isError
            ? "adminSettings.configuration.error"
            : query.isPending
              ? "common.loading"
              : enabled
                ? "adminSettings.overview.enabled"
                : "adminSettings.workspace.notConfigured",
        )}
      </span>
    </Link>
  );
}
