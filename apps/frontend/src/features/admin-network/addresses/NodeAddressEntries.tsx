import { useTranslation } from "react-i18next";
import type { NodeAddressView } from "@shared/types";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import type { AddressFilter } from "../config/addressOptions";

export function NodeAddressEntries({
  addresses,
  filter,
  canEdit,
  onEdit,
}: {
  addresses: NodeAddressView[];
  filter: AddressFilter;
  canEdit: boolean;
  onEdit: (address?: NodeAddressView) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3 p-5">
      {canEdit && (
        <button
          type="button"
          onClick={() => onEdit()}
          className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
        >
          {t("network.addresses.add")}
        </button>
      )}
      {!addresses.length && (
        <p className="text-sm text-text-secondary">
          {t("network.addresses.empty")}
        </p>
      )}
      {addresses.map((address) => (
        <article
          key={address.id}
          className="rounded-xl border border-border-subtle bg-background/50 p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">{address.name}</h3>
              {address.isDefault && (
                <span className="rounded-lg bg-primary/15 px-2 py-1 text-xs text-primary">
                  {t("network.addresses.defaultBadge")}
                </span>
              )}
              <span
                className={`text-xs ${address.isEnabled ? "text-status-success" : "text-text-secondary"}`}
              >
                {t(address.isEnabled ? "common.enabled" : "network.disabled")}
              </span>
            </div>
            {canEdit && (
              <button
                type="button"
                className="rounded-lg border border-border-subtle px-3 py-2 text-sm text-primary"
                aria-label={t("network.addresses.editNamed", {
                  name: address.name,
                })}
                onClick={() => onEdit(address)}
              >
                {t("common.edit")}
              </button>
            )}
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {(
              [
                ...(filter === "all" || filter === "connection"
                  ? ["host", "alias", "bindIp"]
                  : []),
                ...(filter === "hostname" ? ["hostname"] : []),
                ...(filter === "all" || filter === "ipv4" ? ["ipv4"] : []),
                ...(filter === "all" || filter === "ipv6" ? ["ipv6"] : []),
              ] as const
            ).map((key) => {
              const value =
                key === "hostname"
                  ? address.alias
                  : address[
                      key as "host" | "alias" | "bindIp" | "ipv4" | "ipv6"
                    ];
              return (
                <div key={key}>
                  <dt className="text-xs text-text-secondary">
                    {t(
                      key === "hostname"
                        ? "network.admin.addressKind.hostname"
                        : `network.addresses.fields.${key}`,
                    )}
                  </dt>
                  <dd className="mt-1 break-all font-mono">
                    {value ? (
                      <PrivateValue value={value} />
                    ) : (
                      t("network.admin.notSet")
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="mt-3 border-t border-border-subtle pt-3 text-xs text-text-secondary">
            {t("network.addresses.usage", {
              services: address.allocations,
              pools: address.pools,
              ports: address.allocations + address.reservations,
            })}
          </p>
        </article>
      ))}
    </div>
  );
}
