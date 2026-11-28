import { useTranslation } from "react-i18next";
import type { AdminNetworkNode, NodeAddressView } from "@shared/types";
import type { AddressFilter, AddressKind } from "../config/addressOptions";
import { NetworkAddressCard } from "./NetworkAddressCard";

export function NetworkAddressList({
  rows,
  filter,
  canEdit,
  onEdit,
  onPorts,
  onManage,
}: {
  rows: AdminNetworkNode[];
  filter: AddressFilter;
  canEdit: boolean;
  onEdit: (node: AdminNetworkNode, kind: AddressKind) => void;
  onPorts: (nodeId: string) => void;
  onManage?: (node: AdminNetworkNode, address?: NodeAddressView) => void;
}) {
  const { t } = useTranslation();
  if (!rows.length)
    return (
      <p className="rounded-2xl border border-border-subtle p-6 text-text-secondary">
        {t("network.admin.empty")}
      </p>
    );
  return (
    <div className="space-y-4">
      {rows.map((node, index) => (
        <NetworkAddressCard
          key={node.id}
          node={node}
          filter={filter}
          defaultOpen={index === 0}
          canEdit={canEdit}
          onEdit={onEdit}
          onPorts={onPorts}
          onManage={onManage}
        />
      ))}
    </div>
  );
}
