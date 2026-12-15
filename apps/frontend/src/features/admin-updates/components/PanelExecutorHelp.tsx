import type { PanelUpdateExecutorStatus } from "@shared/types";
import { useTranslation } from "react-i18next";

export function PanelExecutorHelp({
  status,
}: {
  status?: PanelUpdateExecutorStatus;
}) {
  const { t, i18n } = useTranslation();
  if (!status) return null;
  return (
    <div
      className={`space-y-2 rounded-xl border p-4 text-sm ${status.available ? "border-emerald-500/30 text-emerald-300" : "border-amber-500/30 text-amber-300"}`}
    >
      <p role="status">{t(`panelUpdates.executor.${status.reason}`)}</p>
      {status.lastContact && (
        <p className="text-xs text-text-secondary">
          {t("panelUpdates.hostHelp.lastContact")}:{" "}
          {new Date(status.lastContact).toLocaleString(i18n.resolvedLanguage)}
        </p>
      )}
      {status.retryAt && (
        <p className="text-xs text-text-secondary">
          {t("panelUpdates.hostHelp.retryAt")}:{" "}
          {new Date(status.retryAt).toLocaleTimeString(i18n.resolvedLanguage)}
        </p>
      )}
      {status.managed && (
        <p className="text-xs">{t("panelUpdates.hostHelp.managed")}</p>
      )}
      <details className="text-text-secondary">
        <summary className="cursor-pointer font-medium">
          {t("panelUpdates.hostHelp.title")}
        </summary>
        <div className="mt-3 space-y-3">
          <p>{t("panelUpdates.hostHelp.description")}</p>
          <p>{t("panelUpdates.hostHelp.windows")}</p>
          <p>{t("panelUpdates.hostHelp.linux")}</p>
          <p>{t("panelUpdates.hostHelp.commands")}</p>
          <pre className="overflow-x-auto rounded-lg bg-background p-3 text-xs">
            {
              "node /path/to/cli.cjs diagnose --config /path/to/.panel-updater/host.json\nnode /path/to/cli.cjs install-autostart --config /path/to/.panel-updater/host.json\nnode /path/to/cli.cjs start-autostart --config /path/to/.panel-updater/host.json"
            }
          </pre>
          <p>{t("panelUpdates.hostHelp.safety")}</p>
          <a
            className="inline-block text-primary underline"
            href="https://github.com/Tyravex/panel/blob/main/deployment/updater/README.md#autostart"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("panelUpdates.hostHelp.documentation")}
          </a>
        </div>
      </details>
    </div>
  );
}
