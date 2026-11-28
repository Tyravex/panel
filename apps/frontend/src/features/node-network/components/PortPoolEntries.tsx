import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  networkBindingsConflict,
  type NodeNetworkView,
  type NodePortPoolView,
  type NodePortState,
  type NetworkProtocol,
} from "@shared/types";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function PortPoolEntries({
  data,
  pool,
  ports,
  busy,
  canEdit,
  canReserve,
  serviceId,
  label,
  onState,
  onReserve,
  onRelease,
}: {
  data: NodeNetworkView;
  pool: NodePortPoolView;
  ports: number[];
  busy: boolean;
  canEdit: boolean;
  canReserve: boolean;
  serviceId: string;
  label: string;
  onState: (poolId: string, port: number, state: NodePortState) => void;
  onReserve: (input: {
    addressId?: string;
    port: number;
    protocol: NetworkProtocol;
    serviceId: string;
    label: string;
  }) => void;
  onRelease: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [showRemoved, setShowRemoved] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  const occupied = new Map(
    data.allocations
      .filter(
        (row) =>
          row.protocol === pool.protocol &&
          networkBindingsConflict(row.bindIp, pool.bindIp),
      )
      .map((row) => [row.port, row]),
  );
  const exclusions = new Map(
    pool.exclusions?.map((row) => [row.hostPort, row.state]),
  );
  const used = [...occupied.keys()].filter(
    (port) => port >= pool.startPort && port <= pool.endPort,
  ).length;
  const blocked = [...exclusions.keys()].filter(
    (port) => !occupied.has(port),
  ).length;
  const free = pool.isEnabled
    ? Math.max(0, pool.endPort - pool.startPort + 1 - used - blocked)
    : 0;
  return (
    <>
      <p className="text-sm text-text-secondary">
        {t("network.portCounts", { used, free, excluded: exclusions.size })}
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={showRemoved}
          onChange={(event) => setShowRemoved(event.target.checked)}
        />
        {t("network.showRemovedPorts")}
      </label>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {["port", "status", "service", "actions"].map((key) => (
                <th key={key} className="p-3">
                  {t(`network.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ports
              .filter(
                (port) => showRemoved || exclusions.get(port) !== "REMOVED",
              )
              .map((port) => {
                const row = occupied.get(port),
                  state = exclusions.get(port);
                const available = pool.isEnabled && !state;
                return (
                  <tr key={port} className="border-t border-border-subtle">
                    <td className="p-3 font-mono">
                      <PrivateValue value={`${port}/${pool.protocol}`} />
                    </td>
                    <td className="p-3 text-xs">
                      <p
                        className={
                          row
                            ? "text-status-warning"
                            : available
                              ? "text-status-success"
                              : "text-status-danger"
                        }
                      >
                        {t(
                          row
                            ? row.primary
                              ? "network.primary"
                              : "network.reserved"
                            : state === "REMOVED"
                              ? "network.portRemoved"
                              : !available
                                ? "network.portDisabled"
                                : "network.free",
                        )}
                      </p>
                      {row && !available && (
                        <p className="mt-1 text-status-danger">
                          {t("network.portDisabledNewClaims")}
                        </p>
                      )}
                    </td>
                    <td className="p-3">
                      {row?.serviceId ? (
                        <Link
                          to={`/admin/services/${encodeURIComponent(row.serviceId)}`}
                          className="text-primary"
                        >
                          {row.serviceName}
                          <span className="ml-1 text-xs">{row.label}</span>
                        </Link>
                      ) : row ? (
                        t("network.occupied")
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-3">
                        {canReserve &&
                          (row ? (
                            !row.primary && (
                              <button
                                disabled={busy}
                                type="button"
                                className="text-status-danger disabled:opacity-40"
                                onClick={() => onRelease(row.id)}
                              >
                                {t("network.release")}
                              </button>
                            )
                          ) : (
                            <button
                              disabled={busy || !serviceId || !available}
                              type="button"
                              className="text-primary disabled:opacity-40"
                              onClick={() =>
                                onReserve({
                                  serviceId,
                                  port,
                                  protocol: pool.protocol,
                                  label,
                                  ...(pool.addressId
                                    ? { addressId: pool.addressId }
                                    : {}),
                                })
                              }
                            >
                              {t("network.reserve")}
                            </button>
                          ))}
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              className="text-primary disabled:opacity-40"
                              onClick={() =>
                                onState(
                                  pool.id,
                                  port,
                                  state ? "ENABLED" : "DISABLED",
                                )
                              }
                            >
                              {t(
                                state === "REMOVED"
                                  ? "network.restorePort"
                                  : state
                                    ? "network.enablePort"
                                    : "network.disablePort",
                              )}
                            </button>
                            {state !== "REMOVED" && (
                              <button
                                type="button"
                                disabled={busy || !!row}
                                title={
                                  row ? t("network.portInUseHelp") : undefined
                                }
                                className="text-status-danger disabled:opacity-40"
                                onClick={() => setRemoving(port)}
                              >
                                {t("network.removePort")}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {removing !== null && (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-status-danger/30 bg-status-danger/5 p-4"
        >
          <h4 className="font-semibold">{t("network.removePort")}</h4>
          <p className="text-sm text-text-secondary">
            {t("network.removePortHelp")}
          </p>
          <p className="mt-3 font-mono">
            <PrivateValue value={`${removing}/${pool.protocol}`} />
          </p>
          <div className="mt-5 flex gap-3">
            <button
              type="button"
              disabled={busy}
              className="rounded-xl border border-status-danger/30 bg-status-danger/10 px-4 py-2 text-status-danger"
              onClick={() => {
                onState(pool.id, removing, "REMOVED");
                setRemoving(null);
              }}
            >
              {t("network.confirm")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setRemoving(null)}
            >
              {t("network.cancel")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
