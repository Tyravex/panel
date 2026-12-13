import type { SetupDeploymentInfo } from "@shared/types";
import { useSetupTranslation } from "../../model/useSetupTranslation";

export function AppliedDeployment({
  deployment,
}: {
  deployment?: SetupDeploymentInfo;
}) {
  const { t } = useSetupTranslation();
  return (
    <aside className="space-y-3 rounded-xl border border-border-subtle p-4 text-sm">
      <h3 className="font-semibold">{t("hostPreparationTitle")}</h3>
      <p className="text-text-secondary">{t("hostPreparationHelp")}</p>
      {deployment && (
        <dl className="grid gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-text-secondary">
              {t("installationModeValue")}
            </dt>
            <dd>{t(deployment.installationMode)}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">{t("proxyMode")}</dt>
            <dd>{t(deployment.proxyMode)}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">{t("proxyHttpPort")}</dt>
            <dd>{deployment.proxyHttpPort}</dd>
          </div>
        </dl>
      )}
      <details className="rounded-lg border border-border-subtle p-3">
        <summary className="cursor-pointer rounded text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
          {t("hostLaunchInstructions")}
        </summary>
        <div className="mt-3 space-y-3 text-text-secondary">
          <p>{t("hostLaunchHelp")}</p>
          <dl className="space-y-2">
            <div>
              <dt className="font-medium text-text-primary">Windows</dt>
              <dd>
                <code>.\install-panel.cmd</code>
              </dd>
            </div>
            <div>
              <dt className="font-medium text-text-primary">Linux</dt>
              <dd>
                <code>sh ./install-panel.sh</code>
              </dd>
            </div>
          </dl>
        </div>
      </details>
    </aside>
  );
}
