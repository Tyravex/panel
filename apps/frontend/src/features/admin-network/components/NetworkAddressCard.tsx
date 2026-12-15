import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Pencil, Server } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AdminNetworkNode, NodeAddressView } from "@shared/types";
import { NodeAddressEntries } from "../addresses/NodeAddressEntries";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import {
  addressKinds,
  addressHelpKeys,
  nodeAddress,
  type AddressFilter,
  type AddressKind,
} from "../config/addressOptions";

export function NetworkAddressCard({
  node,
  filter,
  defaultOpen,
  canEdit,
  onEdit,
  onPorts,
  onManage,
}: {
  node: AdminNetworkNode;
  filter: AddressFilter;
  defaultOpen: boolean;
  canEdit: boolean;
  onEdit: (node: AdminNetworkNode, kind: AddressKind) => void;
  onPorts: (nodeId: string) => void;
  onManage?: (node: AdminNetworkNode, address?: NodeAddressView) => void;
}) {
  const { t } = useTranslation();
  const contentId = useId();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 p-5 text-left transition-colors hover:bg-primary/5 focus-visible:outline focus-visible:outline-primary"
      >
        <span className="rounded-xl bg-primary/10 p-3 text-primary">
          <Server size={22} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{node.name}</span>
          <span className="mt-1 block text-xs text-text-secondary">
            {t("network.admin.nodePorts", {
              pools: node.pools,
              count: node.primaryPorts + node.reservations,
            })}
          </span>
        </span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={`shrink-0 text-text-secondary transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div
          id={contentId}
          role="region"
          aria-label={t("network.admin.nodeAddresses", { name: node.name })}
          className="border-t border-border-subtle"
        >
          {node.addresses !== undefined ? (
            <NodeAddressEntries
              addresses={node.addresses}
              filter={filter}
              canEdit={canEdit}
              onEdit={(address) => onManage?.(node, address)}
            />
          ) : (
            <div className="divide-y divide-border-subtle">
              {addressKinds
                .filter((kind) => filter === "all" || kind === filter)
                .map((kind) => {
                  const value = nodeAddress(node, kind);
                  const label = t(`network.admin.addressKind.${kind}`);
                  return (
                    <div
                      key={kind}
                      role="group"
                      aria-label={label}
                      className="grid items-center gap-3 px-5 py-4 md:grid-cols-[minmax(180px,1fr)_minmax(0,2fr)_auto]"
                    >
                      <div className="flex items-center gap-2 text-sm font-medium">
                        {label}
                        <InfoTip
                          label={t("network.admin.addressInfo", {
                            type: label,
                          })}
                        >
                          {t(addressHelpKeys[kind])}
                        </InfoTip>
                      </div>
                      <div className="break-all font-mono text-sm">
                        {value ? (
                          <PrivateValue value={value} />
                        ) : (
                          <span className="font-sans text-text-secondary">
                            {t(
                              kind === "connection"
                                ? "network.admin.notSet"
                                : "network.admin.optionalNotSet",
                            )}
                          </span>
                        )}
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onEdit(node, kind)}
                          aria-label={t("network.admin.editAddress", {
                            type: label,
                            name: node.name,
                          })}
                          className="inline-flex w-fit items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-primary hover:bg-primary/10"
                        >
                          <Pencil size={14} aria-hidden="true" />
                          {t("common.edit")}
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle bg-background/40 px-5 py-4 text-sm">
            <Link
              to={`/admin/nodes/${node.id}?tab=network`}
              className="rounded-lg border border-border-subtle px-3 py-2 text-primary hover:bg-primary/10"
            >
              {t("network.admin.openNode")}
            </Link>
            <button
              type="button"
              onClick={() => onPorts(node.id)}
              className="rounded-lg border border-border-subtle px-3 py-2 hover:bg-white/5"
            >
              {t("network.admin.viewPorts")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
