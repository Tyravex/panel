import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import type { DomainZone } from "@shared/types";
import { domainsApi } from "./api/domainsApi";
import { domainError } from "./lib/domainError";
import { DomainSettingsForm } from "./components/DomainSettingsForm";
import { DomainZoneForm } from "./components/DomainZoneForm";
import { NodeDomainEndpointForm } from "./components/NodeDomainEndpointForm";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function AdminDomains() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const canEdit = !!user?.permissions.includes("settings:manage");
  const canEditNode = !!user?.permissions.includes("node:manage");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<DomainZone | "new" | null>(null);
  const query = useQuery({
    queryKey: ["domain-administration", user?.id],
    queryFn: ({ signal }) => domainsApi.administration(signal),
    retry: false,
  });
  async function action(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      setEditing(null);
      await query.refetch();
    } catch (failure) {
      setError(domainError(failure, t));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <h1 className="text-3xl font-bold">{t("domains.adminTitle")}</h1>
      <p className="text-sm text-text-secondary">{t("domains.adminHelp")}</p>
      {(error || query.isError) && (
        <p
          role="alert"
          className="rounded-xl border border-rose-400/25 p-4 text-rose-300"
        >
          {error || domainError(query.error, t)}
        </p>
      )}
      {query.isPending && <p role="status">{t("domains.loading")}</p>}
      {query.data && (
        <>
          <DomainSettingsForm
            key={`settings-${query.dataUpdatedAt}`}
            settings={query.data.settings}
            busy={busy}
            canEdit={canEdit}
            onSave={(input) => void action(() => domainsApi.settings(input))}
          />
          <section className="space-y-4">
            <div className="flex justify-between gap-3">
              <h2 className="text-xl font-semibold">{t("domains.zones")}</h2>
              {canEdit && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEditing("new")}
                  className="rounded-xl bg-primary px-4 py-2 text-sm text-white"
                >
                  {t("domains.addZone")}
                </button>
              )}
            </div>
            <p className="text-sm text-text-secondary">
              {t(
                query.data.providerConfigured
                  ? "domains.providerReady"
                  : "domains.providerMissing",
              )}
            </p>
            {editing && (
              <DomainZoneForm
                key={editing === "new" ? "new" : editing.id}
                zone={editing === "new" ? undefined : editing}
                busy={busy}
                onCancel={() => setEditing(null)}
                onSave={(input) =>
                  void action(() =>
                    domainsApi.zone(
                      input,
                      editing === "new" ? undefined : editing.id,
                    ),
                  )
                }
              />
            )}
            <div className="grid gap-4 md:grid-cols-2">
              {query.data.zones.map((zone) => (
                <article
                  className="rounded-2xl border border-border-subtle bg-surface p-5"
                  key={zone.id}
                >
                  <h3 className="font-semibold">
                    <PrivateValue value={zone.hostname} />
                  </h3>
                  <p className="mt-2 text-sm text-text-secondary">
                    {zone.provider} ·{" "}
                    {t(
                      zone.enabled
                        ? "domains.enabled"
                        : "domains.disabledShort",
                    )}
                    {zone.automatic && ` · ${t("domains.automatic")}`}
                  </p>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={busy}
                      className="mt-4 text-sm text-primary"
                      onClick={() => setEditing(zone)}
                    >
                      {t("domains.editZone")}
                    </button>
                  )}
                </article>
              ))}
            </div>
            {!query.data.zones.length && (
              <p className="rounded-2xl border border-dashed border-border-subtle p-6 text-sm text-text-secondary">
                {t("domains.noZones")}
              </p>
            )}
          </section>
          <section className="space-y-4">
            <h2 className="text-xl font-semibold">{t("domains.endpoints")}</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {query.data.nodes.map((node) => (
                <NodeDomainEndpointForm
                  key={`${node.id}-${query.dataUpdatedAt}`}
                  node={node}
                  canEdit={canEditNode}
                  busy={busy}
                  onSave={(input) =>
                    void action(() => domainsApi.endpoint(node.id, input))
                  }
                />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
