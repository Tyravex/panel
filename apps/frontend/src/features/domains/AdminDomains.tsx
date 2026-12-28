import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { DomainZone } from "@shared/types";
import { domainsApi } from "./api/domainsApi";
import { domainError } from "./lib/domainError";
import { DomainSettingsForm } from "./components/DomainSettingsForm";
import { DomainZoneForm } from "./components/DomainZoneForm";
import { DomainZonesPanel } from "./components/DomainZonesPanel";
import { DomainEggRulesPanel } from "./components/DomainEggRulesPanel";
import { DomainProvidersPanel } from "./components/DomainProvidersPanel";
import { AdminDomainDiagnostics } from "./components/AdminDomainDiagnostics";
import { AdminDomainAssignments } from "./components/AdminDomainAssignments";
import { Modal } from "@/shared/ui/dialog/Modal";

export function AdminDomains({ embedded = false }: { embedded?: boolean }) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const canEdit = !!user?.permissions.includes("domain:manage");
  const [params, setParams] = useSearchParams();
  const tabKey = embedded ? "section" : "tab";
  const tab = [
    "zones",
    "providers",
    "rules",
    "assignments",
    "diagnostics",
  ].includes(params.get(tabKey) ?? "")
    ? params.get(tabKey)!
    : "zones";
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<DomainZone | "new" | null>(null),
    [settingsOpen, setSettingsOpen] = useState(false);
  const [initialProvider, setInitialProvider] = useState<
    "CLOUDFLARE" | "MANUAL"
  >("MANUAL");
  const query = useQuery({
    queryKey: ["domain-administration", user?.id],
    queryFn: ({ signal }) => domainsApi.administration(signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
  async function action(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      await query.refetch();
      return true;
    } catch (reason) {
      setError(domainError(reason, t));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={embedded ? "space-y-6" : "mx-auto max-w-7xl space-y-6"}>
      {!embedded && (
        <header>
          <h1 className="text-3xl font-bold">{t("domains.adminTitle")}</h1>
          <p className="mt-2 max-w-3xl text-sm text-text-secondary">
            {t("domains.ui.adminHelp")}
          </p>
        </header>
      )}
      {(error || query.isError) && (
        <p
          role="alert"
          className="rounded-xl border border-status-danger/25 p-4 text-sm text-status-danger"
        >
          {error ?? domainError(query.error, t)}
        </p>
      )}
      {query.isPending && <p role="status">{t("domains.loading")}</p>}
      {query.data && (
        <>
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border-subtle bg-surface p-5">
            <div>
              <h2 className="font-semibold">{t("domains.ui.policyTitle")}</h2>
              <p className="mt-2 text-sm text-text-secondary">
                {t(
                  query.data.settings.enabled
                    ? "domains.enabled"
                    : "domains.disabledShort",
                )}{" "}
                ·{" "}
                {t("domains.ui.limitsSummary", {
                  managed: query.data.settings.managedLimit,
                  custom: query.data.settings.customLimit,
                })}
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(true);
                  setError(null);
                }}
                className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
              >
                {t("domains.ui.configureSettings")}
              </button>
            )}
          </section>
          <nav
            aria-label={t("domains.ui.navigation")}
            className="flex flex-wrap gap-2 rounded-2xl border border-border-subtle bg-surface p-2"
          >
            {[
              "zones",
              "providers",
              "rules",
              ...(user?.permissions.includes("service:read:any")
                ? ["assignments"]
                : []),
              "diagnostics",
            ].map((key) => (
              <button
                key={key}
                type="button"
                aria-current={tab === key ? "page" : undefined}
                onClick={() =>
                  setParams((previous) => {
                    previous.set(tabKey, key);
                    previous.delete("page");
                    previous.delete("search");
                    previous.delete("status");
                    return previous;
                  })
                }
                className={`rounded-xl px-4 py-3 text-sm ${tab === key ? "bg-primary/15 font-medium text-primary" : "text-text-secondary hover:bg-primary/5"}`}
              >
                {t(`domains.ui.tab.${key}`)}
              </button>
            ))}
          </nav>
          {tab === "zones" && (
            <DomainZonesPanel
              zones={query.data.zones}
              canEdit={canEdit}
              onEdit={(zone) => {
                setInitialProvider("MANUAL");
                setEditing(zone);
                setError(null);
              }}
            />
          )}
          {tab === "providers" && (
            <DomainProvidersPanel
              data={query.data}
              canEdit={canEdit}
              onAdd={(provider) => {
                setInitialProvider(provider);
                setEditing("new");
                setError(null);
              }}
            />
          )}
          {tab === "rules" && (
            <DomainEggRulesPanel
              data={query.data}
              busy={busy}
              canEdit={canEdit}
              onSave={(input, id) => action(() => domainsApi.zone(input, id))}
            />
          )}
          {tab === "assignments" && <AdminDomainAssignments />}
          {tab === "diagnostics" && (
            <AdminDomainDiagnostics
              data={query.data}
              canReadNodes={!!user?.permissions.includes("node:read")}
            />
          )}
          {editing && (
            <Modal
              open
              title={t(
                editing === "new" ? "domains.addZone" : "domains.editZone",
              )}
              busy={busy}
              onClose={() => setEditing(null)}
            >
              {error && (
                <p role="alert" className="mb-4 text-sm text-status-danger">
                  {error}
                </p>
              )}
              <DomainZoneForm
                initialProvider={initialProvider}
                zone={editing === "new" ? undefined : editing}
                busy={busy}
                onCancel={() => setEditing(null)}
                onSave={(input) => {
                  void action(() =>
                    domainsApi.zone(
                      input,
                      editing === "new" ? undefined : editing.id,
                    ),
                  ).then((ok) => {
                    if (ok) setEditing(null);
                  });
                }}
              />
            </Modal>
          )}
          {settingsOpen && (
            <Modal
              open
              title={t("domains.ui.policyTitle")}
              busy={busy}
              onClose={() => setSettingsOpen(false)}
            >
              {error && (
                <p role="alert" className="mb-4 text-sm text-status-danger">
                  {error}
                </p>
              )}
              <DomainSettingsForm
                settings={query.data.settings}
                busy={busy}
                canEdit={canEdit}
                onSave={(input) => {
                  void action(() => domainsApi.settings(input)).then((ok) => {
                    if (ok) setSettingsOpen(false);
                  });
                }}
              />
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
