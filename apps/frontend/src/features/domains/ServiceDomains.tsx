import { useServicePermission } from "@/entities/service/model/ServiceAccessContext";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, RefreshCw } from "lucide-react";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { domainsApi } from "./api/domainsApi";
import { domainError } from "./lib/domainError";
import { AddDomainForm } from "./components/AddDomainForm";
import { ServiceDomainCard } from "./components/ServiceDomainCard";
import { ServiceDomainsTable } from "./components/ServiceDomainsTable";
import { ServiceConnectionHeader } from "./components/ServiceConnectionHeader";
import { DomainDiagnostics } from "./components/DomainDiagnostics";
import { Modal } from "@/shared/ui/dialog/Modal";
import { ServiceNetworkInfo } from "@/features/node-network/ServiceNetworkInfo";
import { useServiceNetwork } from "@/features/node-network/hooks/useServiceNetwork";

export function ServiceDomains({
  serviceId,
  admin = false,
}: {
  serviceId: string;
  admin?: boolean;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];
  const memberCanManage = useServicePermission("service:settings:update");
  const canManage =
    (!admin && memberCanManage) ||
    (admin &&
      permissions.includes("domain:manage") &&
      permissions.includes("service:manage:any"));
  const canReadNetwork = !admin || permissions.includes("network:read");
  const [busy, setBusy] = useState(false),
    [adding, setAdding] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null),
    [replacingId, setReplacingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const guard = useUnsavedChanges(false);
  const query = useQuery({
    queryKey: ["service-domains", serviceId, admin],
    queryFn: ({ signal }) => domainsApi.service(serviceId, admin, signal),
    refetchInterval: 30000,
    retry: false,
  });
  const network = useServiceNetwork(serviceId, admin, canReadNetwork);
  const tab = [
    "domains",
    ...(canReadNetwork ? ["ports"] : []),
    "diagnostics",
  ].includes(params.get("tab") ?? "")
    ? params.get("tab")!
    : "domains";
  const selected = query.data?.domains.find(
    (domain) => domain.id === selectedId,
  );
  async function action(work: () => Promise<unknown>) {
    if (!canManage) return false;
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t("domains.ui.pageTitle")}</h1>
          {query.data && (
            <p className="mt-2 text-sm text-text-secondary">
              {query.data.serviceName} · {serviceId}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={query.isFetching || network.isFetching}
            onClick={() =>
              guard.requestAction(() => {
                void Promise.all([
                  query.refetch(),
                  ...(canReadNetwork ? [network.refetch()] : []),
                ]);
              })
            }
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2 text-sm"
          >
            <RefreshCw size={16} />
            {t("domains.refresh")}
          </button>
          {canManage && (
            <button
              type="button"
              disabled={!query.data?.enabled || !query.data.endpoint}
              onClick={() => {
                setAdding(true);
                setError(null);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              <Plus size={16} />
              {t("domains.add")}
            </button>
          )}
        </div>
      </div>
      {query.isPending && <p role="status">{t("domains.loading")}</p>}
      {(error || query.isError) && (
        <p
          role="alert"
          className="rounded-xl border border-status-danger/25 p-4 text-sm text-status-danger"
        >
          {error ?? domainError(query.error, t)}
        </p>
      )}
      <ServiceConnectionHeader
        network={network.data}
        domains={query.data}
        context={{ id: serviceId }}
      />
      {query.data && !query.data.enabled && (
        <p className="rounded-xl border border-status-warning/25 bg-status-warning/5 p-4 text-sm text-status-warning">
          {t("domains.disabled")}
        </p>
      )}
      {query.data && !query.data.endpoint && (
        <p className="rounded-xl border border-border-subtle bg-surface p-4 text-sm text-text-secondary">
          {t("domains.ui.noDnsEndpoint")}
        </p>
      )}
      <nav
        aria-label={t("domains.ui.navigation")}
        className="flex flex-wrap gap-2 rounded-2xl border border-border-subtle bg-surface p-2"
      >
        {(
          [
            "domains",
            ...(canReadNetwork ? ["ports"] : []),
            "diagnostics",
          ] as const
        ).map((key) => (
          <button
            key={key}
            type="button"
            aria-current={tab === key ? "page" : undefined}
            onClick={() =>
              guard.requestAction(() =>
                setParams((previous) => {
                  previous.set("tab", key);
                  return previous;
                }),
              )
            }
            className={`rounded-xl px-4 py-3 text-sm ${tab === key ? "bg-primary/15 font-medium text-primary" : "text-text-secondary hover:bg-primary/5"}`}
          >
            {t(`domains.ui.tab.${key}`)}
          </button>
        ))}
      </nav>
      {query.data && tab === "domains" && (
        <ServiceDomainsTable
          domains={query.data.domains}
          onSelect={(domain) => setSelectedId(domain.id)}
        />
      )}
      {tab === "ports" && canReadNetwork && (
        <ServiceNetworkInfo serviceId={serviceId} admin={admin} />
      )}
      {query.data && tab === "diagnostics" && (
        <DomainDiagnostics
          data={query.data}
          network={network.data}
          busy={busy}
          canManage={canManage}
          onCheck={(id) => {
            void action(() => domainsApi.check(serviceId, admin, id));
          }}
        />
      )}
      {query.data && (adding || replacingId) && (
        <Modal
          open
          title={t(replacingId ? "domains.replace" : "domains.add")}
          description={t("domains.ui.addHelp")}
          busy={busy}
          onClose={() => {
            setAdding(false);
            setReplacingId(null);
            setError(null);
          }}
        >
          {error && (
            <p role="alert" className="mb-4 text-sm text-status-danger">
              {error}
            </p>
          )}
          <AddDomainForm
            data={{
              ...query.data,
              domains: query.data.domains.filter(
                (domain) => domain.id !== replacingId,
              ),
            }}
            kind={
              query.data.domains.find((domain) => domain.id === replacingId)
                ?.kind
            }
            busy={busy}
            onAdd={async (input) => {
              const ok = await action(() =>
                replacingId
                  ? domainsApi.replace(serviceId, admin, replacingId, input)
                  : domainsApi.add(serviceId, admin, input),
              );
              if (ok) {
                setAdding(false);
                setReplacingId(null);
              }
              return ok;
            }}
          />
        </Modal>
      )}
      {selected && (
        <Modal
          open
          title={t("domains.ui.details")}
          busy={busy}
          onClose={() => setSelectedId(null)}
        >
          <ServiceDomainCard
            domain={selected}
            busy={busy || !canManage}
            enabled={(query.data?.enabled ?? false) && canManage}
            onAction={(kind, value) => {
              if (!canManage) return;
              if (kind === "replace") {
                setReplacingId(selected.id);
                setSelectedId(null);
                setError(null);
                return;
              }
              void action(() =>
                kind === "check"
                  ? domainsApi.check(serviceId, admin, selected.id)
                  : kind === "remove"
                    ? domainsApi.remove(serviceId, admin, selected.id)
                    : domainsApi.edit(
                        serviceId,
                        admin,
                        selected.id,
                        kind === "primary"
                          ? { isPrimary: true }
                          : { alias: value },
                      ),
              );
            }}
          />
        </Modal>
      )}
    </div>
  );
}
