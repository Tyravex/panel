import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { ListPagination } from "@/shared/ui/pagination/ListPagination";
import { useNodeServices } from "./useNodeServices";

export function NodeServices({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation();
  const { query, filter, setFilter, canRead } = useNodeServices(nodeId);
  if (!canRead) return <p>{t("adminNodes.services.noPermission")}</p>;
  return (
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">
            {t("adminNodes.tabs.services")}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            {t("adminNodes.services.help")}
          </p>
        </div>
        <button
          type="button"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
          className="rounded-xl border border-border-subtle px-4 py-2 disabled:opacity-40"
        >
          {t("adminNodes.refresh")}
        </button>
      </header>
      <div className="flex flex-wrap gap-3">
        <label className="min-w-48 flex-1 text-sm">
          {t("adminNodes.services.search")}
          <input
            type="search"
            maxLength={100}
            value={filter.search}
            onChange={(event) =>
              setFilter({ ...filter, search: event.target.value, page: 1 })
            }
            className="mt-1 w-full rounded-xl border border-border-subtle bg-background p-3"
          />
        </label>
        <label className="text-sm">
          {t("adminNodes.services.installStatus")}
          <select
            value={filter.status}
            onChange={(event) =>
              setFilter({ ...filter, status: event.target.value, page: 1 })
            }
            className="mt-1 block rounded-xl border border-border-subtle bg-background p-3"
          >
            <option value="">{t("adminNodes.listPage_allStatuses")}</option>
            {[
              "DRAFT",
              "PENDING_INSTALL",
              "INSTALLING",
              "INSTALLED",
              "FAILED",
            ].map((status) => (
              <option key={status} value={status}>
                {t(`adminNodes.services.status.${status}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-status-danger">
          {t("adminNodes.services.loadError")}
        </p>
      )}
      {query.data && (
        <>
          {!query.data.items.length ? (
            <p className="py-6 text-text-secondary">
              {t("adminNodes.services.empty")}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    {["name", "egg", "installStatus", "connection"].map(
                      (key) => (
                        <th key={key} className="p-3">
                          {t(`adminNodes.services.${key}`)}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {query.data.items.map((service) => (
                    <tr
                      key={service.id}
                      className="border-t border-border-subtle"
                    >
                      <td className="p-3">
                        <Link
                          to={`/admin/services/${encodeURIComponent(service.id)}`}
                          className="font-semibold text-primary"
                        >
                          {service.name}
                        </Link>
                        <p className="mt-1 font-mono text-xs text-text-secondary">
                          {service.id}
                        </p>
                      </td>
                      <td className="p-3">
                        {service.egg
                          ? `${service.egg.name} · ${service.egg.version}`
                          : t("adminNodes.details.unassigned")}
                      </td>
                      <td
                        className={`p-3 ${service.installStatus === "INSTALLED" ? "text-status-success" : service.installStatus === "FAILED" ? "text-status-danger" : "text-text-secondary"}`}
                      >
                        {t(
                          `adminNodes.services.status.${service.installStatus}`,
                        )}
                      </td>
                      <td className="p-3">
                        <PrivateValue value={service.connectionAddress} />
                        <div className="mt-1 flex flex-wrap gap-2 text-xs text-text-secondary">
                          {service.ports.map((port) => (
                            <PrivateValue
                              key={`${port.protocol}:${port.port}`}
                              value={`${port.port}/${port.protocol.toUpperCase()}`}
                            />
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ListPagination
            {...query.data}
            busy={query.isFetching}
            onPage={(page) => setFilter({ ...filter, page })}
          />
        </>
      )}
    </section>
  );
}
