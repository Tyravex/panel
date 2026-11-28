import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { DomainAdministrationView } from "@shared/types";

export function AdminDomainDiagnostics({
  data,
  canReadNodes,
}: {
  data: DomainAdministrationView;
  canReadNodes: boolean;
}) {
  const { t } = useTranslation();
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{t("domains.ui.diagnostics")}</h2>
      <p className="text-sm text-text-secondary">
        {t("domains.ui.adminDiagnosticsHelp")}
      </p>
      {canReadNodes ? (
        data.nodes.map((node) => (
          <article
            key={node.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border-subtle bg-surface p-5"
          >
            <div>
              <h3 className="font-medium">{node.name}</h3>
              <p
                className={`mt-2 text-sm ${node.endpoint ? "text-status-success" : "text-status-warning"}`}
              >
                {t(
                  node.endpoint
                    ? "domains.ui.configured"
                    : "domains.ui.notConfigured",
                )}
              </p>
            </div>
            <Link
              className="rounded-xl border border-border-subtle px-4 py-2 text-sm text-primary"
              to={`/admin/nodes/${node.id}?tab=network`}
            >
              {t("domains.ui.openNode")}
            </Link>
          </article>
        ))
      ) : (
        <p className="text-sm text-text-secondary">
          {t("domains.ui.nodePermission")}
        </p>
      )}
    </section>
  );
}
