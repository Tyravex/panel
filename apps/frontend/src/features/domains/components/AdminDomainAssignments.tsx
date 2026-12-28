import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { ListPagination } from "@/shared/ui/pagination/ListPagination";
import { domainsApi } from "../api/domainsApi";
import { domainError } from "../lib/domainError";

export function AdminDomainAssignments() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(
    ["page", "search", "nodeId", "status"].flatMap((key) =>
      params.get(key) ? [[key, params.get(key)!]] : [],
    ),
  );
  const allowed = !!user?.permissions.includes("service:read:any");
  const query = useQuery({
    queryKey: ["admin-domain-assignments", user?.id, session, values],
    queryFn: ({ signal }) => domainsApi.assignments(values, signal),
    enabled: allowed,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const change = (key: string, value: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== "page") next.delete("page");
        return next;
      },
      { replace: true },
    );
  if (!allowed) return <p>{t("network.admin.serviceAccessRequired")}</p>;
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">
        {t("domains.ui.tab.assignments")}
      </h2>
      <div className="flex flex-wrap gap-3">
        <input
          aria-label={t("network.admin.searchDomains")}
          type="search"
          maxLength={100}
          value={values.search ?? ""}
          onChange={(event) => change("search", event.target.value)}
          placeholder={t("network.admin.searchDomains")}
          className="min-w-64 flex-1 rounded-xl border border-border-subtle bg-surface p-3 text-sm"
        />
        <select
          aria-label={t("network.admin.domainStatus")}
          value={values.status ?? ""}
          onChange={(event) => change("status", event.target.value)}
          className="rounded-xl border border-border-subtle bg-surface p-3 text-sm"
        >
          <option value="">{t("network.admin.allStatuses")}</option>
          {[
            "PENDING",
            "VERIFYING",
            "ACTIVE",
            "ERROR",
            "REMOVING",
            "RELEASED",
          ].map((status) => (
            <option key={status} value={status}>
              {t(`domains.status.${status}`)}
            </option>
          ))}
        </select>
        {values.nodeId && (
          <button
            type="button"
            onClick={() => change("nodeId", "")}
            className="text-sm text-primary"
          >
            {t("network.admin.clearNode")}
          </button>
        )}
      </div>
      {query.isPending && <p role="status">{t("domains.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-status-danger">
          {domainError(query.error, t)}
        </p>
      )}
      {query.data && (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="bg-background text-xs text-text-secondary">
                <tr>
                  {["domain", "service", "node", "port", "status"].map(
                    (key) => (
                      <th key={key} className="p-4">
                        {t(`network.admin.${key}`)}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((domain) => (
                  <tr key={domain.id} className="border-t border-border-subtle">
                    <td className="p-4">
                      <PrivateValue value={domain.hostname} />
                      <p className="mt-1 text-xs text-text-secondary">
                        {domain.alias ||
                          t(
                            domain.kind === "MANAGED"
                              ? "domains.managed"
                              : "domains.custom",
                          )}
                      </p>
                    </td>
                    <td className="p-4">
                      <Link
                        className="text-primary"
                        to={`/admin/services/${domain.service.id}/domains`}
                      >
                        {domain.service.name}
                      </Link>
                    </td>
                    <td className="p-4">{domain.node?.name ?? "—"}</td>
                    <td className="p-4">
                      {domain.port ? (
                        <PrivateValue value={String(domain.port)} />
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-4">
                      <span
                        className={
                          domain.status === "ACTIVE"
                            ? "text-status-success"
                            : domain.status === "ERROR"
                              ? "text-status-danger"
                              : "text-status-warning"
                        }
                      >
                        {t(`domains.status.${domain.status}`)}
                      </span>
                      {domain.errorCode && (
                        <p className="mt-1 max-w-xs text-xs text-text-secondary">
                          {t(`domains.errors.${domain.errorCode}`, {
                            defaultValue: t("domains.failed"),
                          })}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!query.data.items.length && (
              <p className="p-5 text-text-secondary">
                {t("network.admin.emptyDomains")}
              </p>
            )}
          </div>
          <ListPagination
            {...query.data}
            busy={query.isFetching}
            onPage={(page) => change("page", String(page))}
          />
        </>
      )}
    </section>
  );
}
