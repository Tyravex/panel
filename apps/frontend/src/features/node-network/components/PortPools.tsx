import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { NodeNetworkView, NetworkProtocol } from "@shared/types";
import { InfoTip } from "@/shared/ui/InfoTip";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
export function PortPools({
  data,
  busy,
  canEdit,
  canReserve,
  onToggle,
  onRemove,
  onReserve,
  onRelease,
}: {
  data: NodeNetworkView;
  busy: boolean;
  canEdit: boolean;
  canReserve: boolean;
  onToggle: (id: string, enabled: boolean) => void;
  onRemove: (id: string) => void;
  onReserve: (input: {
    port: number;
    protocol: NetworkProtocol;
    serviceId: string;
    label: string;
  }) => void;
  onRelease: (id: string) => void;
}) {
  const { t } = useTranslation();
  const privateAddresses = usePrivateValue();
  const [selected, setSelected] = useState("");
  const [offset, setOffset] = useState(0);
  const [serviceId, setService] = useState("");
  const [label, setLabel] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const pool = data.pools.find((row) => row.id === selected) ?? data.pools[0];
  const occupied = new Map(
    data.allocations.map((row) => [`${row.protocol}:${row.port}`, row]),
  );
  const ports = pool
    ? Array.from(
        {
          length: Math.max(
            0,
            Math.min(50, pool.endPort - pool.startPort + 1 - offset),
          ),
        },
        (_, index) => pool.startPort + offset + index,
      )
    : [];
  const outside = data.allocations.filter(
    (row) =>
      !data.pools.some(
        (pool) =>
          pool.protocol === row.protocol &&
          row.port >= pool.startPort &&
          row.port <= pool.endPort,
      ),
  );
  return (
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5">
      <h3 className="flex items-center gap-2 text-lg font-semibold">
        {t("network.ports")}
        <InfoTip label={t("network.portsInfo")}>
          {t("network.portsHelp")}
        </InfoTip>
      </h3>
      {!data.pools.length && (
        <p className="text-sm text-text-secondary">{t("network.noPools")}</p>
      )}
      {data.pools.length > 0 && (
        <>
          <label className="block text-sm">
            {t("network.pool")}
            <select
              value={pool?.id ?? ""}
              onChange={(event) => {
                setSelected(event.target.value);
                setOffset(0);
              }}
              className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
            >
              {data.pools.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.label || row.protocol.toUpperCase()} ·{" "}
                  {privateAddresses
                    ? t("Navbar.Privacy.hiddenAddress")
                    : `${row.startPort}–${row.endPort}`}{" "}
                  / {row.protocol.toUpperCase()}
                  {!row.isEnabled ? ` · ${t("network.disabled")}` : ""}
                </option>
              ))}
            </select>
          </label>
          {pool && canEdit && (
            <div className="flex flex-wrap gap-3 text-sm">
              <button
                disabled={busy}
                type="button"
                className="rounded-xl border border-border-subtle px-3 py-2"
                onClick={() => onToggle(pool.id, !pool.isEnabled)}
              >
                {t(
                  pool.isEnabled ? "network.disablePool" : "network.enablePool",
                )}
              </button>
              <button
                disabled={busy}
                type="button"
                className="rounded-xl border border-rose-400/25 px-3 py-2 text-rose-300"
                onClick={() => setConfirm(pool.id)}
              >
                {t("network.removePool")}
              </button>
            </div>
          )}
          {confirm && (
            <div
              role="alert"
              className="rounded-xl border border-rose-400/25 p-3 text-sm"
            >
              <p>{t("network.removePoolHelp")}</p>
              <button
                disabled={busy}
                type="button"
                className="mt-2 text-rose-300"
                onClick={() => {
                  onRemove(confirm);
                  setConfirm(null);
                }}
              >
                {t("network.confirm")}
              </button>
              <button
                type="button"
                className="ml-4"
                onClick={() => setConfirm(null)}
              >
                {t("network.cancel")}
              </button>
            </div>
          )}
          {canReserve && (
            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-sm">
                {t("network.assignService")}
                <select
                  value={serviceId}
                  onChange={(event) => setService(event.target.value)}
                  className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
                >
                  <option value="">{t("network.chooseService")}</option>
                  {data.services.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name} · {row.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                {t("network.label")}
                <input
                  maxLength={80}
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
                />
              </label>
            </div>
          )}
          <p className="text-xs text-amber-200">
            {t("network.reservationHelp")}
          </p>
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
                {ports.map((port) => {
                  const row = occupied.get(`${pool.protocol}:${port}`);
                  return (
                    <tr key={port} className="border-t border-border-subtle">
                      <td className="p-3 font-mono">
                        <PrivateValue value={`${port}/${pool.protocol}`} />
                      </td>
                      <td
                        className={`p-3 text-xs ${row ? "text-amber-200" : "text-emerald-300"}`}
                      >
                        {t(
                          row
                            ? row.primary
                              ? "network.primary"
                              : "network.reserved"
                            : "network.free",
                        )}
                      </td>
                      <td className="p-3">
                        {row?.serviceId ? (
                          <Link
                            to={`/admin/services/${row.serviceId}`}
                            className="text-primary"
                          >
                            {row.serviceName}{" "}
                            <span className="text-xs">{row.label}</span>
                          </Link>
                        ) : row ? (
                          t("network.occupied")
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="p-3">
                        {canReserve &&
                          (row ? (
                            !row.primary && (
                              <button
                                disabled={busy}
                                type="button"
                                className="text-rose-300"
                                onClick={() => onRelease(row.id)}
                              >
                                {t("network.release")}
                              </button>
                            )
                          ) : (
                            <button
                              disabled={busy || !serviceId || !pool.isEnabled}
                              type="button"
                              className="text-primary disabled:opacity-40"
                              onClick={() =>
                                onReserve({
                                  serviceId,
                                  port,
                                  protocol: pool.protocol,
                                  label,
                                })
                              }
                            >
                              {t("network.reserve")}
                            </button>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pool && (
            <div className="flex items-center gap-4 text-sm">
              <button
                type="button"
                disabled={!offset}
                onClick={() => setOffset(Math.max(0, offset - 50))}
              >
                {t("network.previous")}
              </button>
              <span>
                <PrivateValue
                  value={`${pool.startPort + offset}–${Math.min(pool.endPort, pool.startPort + offset + 49)}`}
                />
              </span>
              <button
                type="button"
                disabled={pool.startPort + offset + 50 > pool.endPort}
                onClick={() => setOffset(offset + 50)}
              >
                {t("network.next")}
              </button>
            </div>
          )}
        </>
      )}
      {outside.length > 0 && (
        <div className="space-y-2 rounded-xl border border-border-subtle p-4">
          <h4 className="text-sm font-semibold">
            {t("network.existingAllocations")}
          </h4>
          <p className="text-xs text-text-secondary">
            {t("network.existingHelp")}
          </p>
          {outside.map((row) => (
            <p key={row.id} className="text-sm">
              <code>
                <PrivateValue value={`${row.port}/${row.protocol}`} />
              </code>{" "}
              · {row.serviceName ?? t("network.occupied")} ·{" "}
              {t(row.primary ? "network.primary" : "network.reserved")}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
