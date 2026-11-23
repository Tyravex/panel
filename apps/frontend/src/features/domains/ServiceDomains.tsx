import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { domainsApi } from "./api/domainsApi";
import { domainError } from "./lib/domainError";
import { AddDomainForm } from "./components/AddDomainForm";
import { ServiceDomainCard } from "./components/ServiceDomainCard";
import { Modal } from "@/shared/ui/Modal";
import { ServiceNetworkInfo } from '@/features/node-network/ServiceNetworkInfo';

export function ServiceDomains({
  serviceId,
  admin = false,
}: {
  serviceId: string;
  admin?: boolean;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["service-domains", serviceId, admin],
    queryFn: ({ signal }) => domainsApi.service(serviceId, admin, signal),
    refetchInterval: 30000,
    retry: false,
  });
  async function action(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      await query.refetch();
      return true;
    } catch (failure) {
      setError(domainError(failure, t));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <ServiceNetworkInfo serviceId={serviceId} admin={admin}/>
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("domains.title")}</h1>
          {query.data && (
            <p className="mt-1 text-sm text-text-secondary">
              {query.data.serviceName} · {serviceId}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
          className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
        >
          {t("domains.refresh")}
        </button>
      </div>
      {(error || query.isError) && (
        <p
          role="alert"
          className="rounded-xl border border-rose-400/25 p-4 text-sm text-rose-300"
        >
          {error || domainError(query.error, t)}
        </p>
      )}
      {query.isPending && <p role="status">{t("domains.loading")}</p>}
      {query.data && (
        <>
          {!query.data.enabled && (
            <p
              role="status"
              className="rounded-xl border border-amber-400/25 p-4 text-sm text-amber-200"
            >
              {t("domains.disabled")}
            </p>
          )}
          {!query.data.endpoint && (
            <p className="rounded-xl border border-border-subtle bg-surface p-4 text-sm text-text-secondary">
              {t("domains.noEndpoint")}
            </p>
          )}
          <p className="text-sm text-text-secondary">{t("domains.help")}</p>
          <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-4">
              {query.data.domains.length ? (
                query.data.domains.map((domain) => (
                  <ServiceDomainCard
                    key={domain.id}
                    domain={domain}
                    busy={busy}
                    enabled={query.data?.enabled ?? false}
                    onAction={(kind, value) => {
                      if (kind === "replace") {
                        setError(null);
                        setReplacingId(domain.id);
                        return;
                      }
                      void action(() =>
                        kind === "check"
                          ? domainsApi.check(serviceId, admin, domain.id)
                          : kind === "remove"
                            ? domainsApi.remove(serviceId, admin, domain.id)
                            : domainsApi.edit(
                                serviceId,
                                admin,
                                domain.id,
                                kind === "primary"
                                  ? { isPrimary: true }
                                  : { alias: value },
                              ),
                      );
                    }}
                  />
                ))
              ) : (
                <p className="rounded-2xl border border-dashed border-border-subtle p-8 text-center text-text-secondary">
                  {t("domains.empty")}
                </p>
              )}
            </div>
            <AddDomainForm
              data={query.data}
              busy={busy}
              onAdd={(input) =>
                action(() => domainsApi.add(serviceId, admin, input))
              }
            />
          </div>
        </>
      )}
      {query.data && replacingId && (
        <Modal
          open
          title={t("domains.replace")}
          description={t("domains.replaceHelp")}
          busy={busy}
          onClose={() => setReplacingId(null)}
        >
          {error && (
            <p role="alert" className="mb-4 text-sm text-rose-300">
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
            title={t("domains.replace")}
            onAdd={async (input) => {
              const ok = await action(() =>
                domainsApi.replace(serviceId, admin, replacingId, input),
              );
              if (ok) setReplacingId(null);
              return ok;
            }}
          />
        </Modal>
      )}
    </div>
  );
}
