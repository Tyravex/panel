import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { AdminNetworkNode, NodeAddressView } from "@shared/types";
import { NodeAddressManager } from "../addresses/NodeAddressManager";
import { networkError } from "@/features/node-network/networkError";
import { ListPagination } from "@/shared/ui/pagination/ListPagination";
import {
  useNetworkFilters,
  useNetworkIdentity,
  useNetworkNodes,
} from "../hooks/useNetworkLists";
import {
  canManageNodeNetwork,
  type NetworkView,
} from "../config/networkNavigation";
import { NetworkListFilters } from "./NetworkListFilters";
import { NetworkNodesTable } from "./NetworkNodesTable";
import { NodeAddressEditor } from "./NodeAddressEditor";
import { parseAddressFilter, type AddressKind } from "../config/addressOptions";
import { NetworkAddressList } from "./NetworkAddressList";
import { NetworkAddressFilter } from "./NetworkAddressFilter";

export function NetworkNodesView({
  view,
}: {
  view: Exclude<NetworkView, "domains" | "ports">;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, allowed } = useNetworkIdentity();
  const { values, change } = useNetworkFilters();
  const query = useNetworkNodes(values);
  const [editing, setEditing] = useState<{
    node: AdminNetworkNode;
    kind: AddressKind;
  } | null>(null);
  const [params, setParams] = useSearchParams();
  const [managedAddress, setManagedAddress] = useState<{
    nodeId: string;
    address?: NodeAddressView;
  } | null>(null);
  const addressFilter = parseAddressFilter(params.get("addressType"));
  const autoEditing =
    params.get("edit") === "1" && canManageNodeNetwork(user?.permissions ?? [])
      ? query.data?.items.find((row) => row.id === params.get("nodeId"))
      : null;
  const selectedEditor =
    editing ??
    (autoEditing ? { node: autoEditing, kind: "connection" as const } : null);
  const onPorts = (nodeId: string) =>
    navigate(`/admin/network/ports?nodeId=${encodeURIComponent(nodeId)}`);
  function closeEditor() {
    setEditing(null);
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete("edit");
        return next;
      },
      { replace: true },
    );
  }
  if (!allowed)
    return (
      <p className="rounded-2xl border border-border-subtle p-5 text-text-secondary">
        {t("network.admin.nodeAccessRequired")}
      </p>
    );
  return (
    <div className="space-y-5">
      {view === "addresses" &&
        canManageNodeNetwork(user?.permissions ?? []) && (
          <button
            type="button"
            onClick={() => setManagedAddress({ nodeId: values.nodeId ?? "" })}
            className="rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white"
          >
            {t("network.addresses.add")}
          </button>
        )}
      <p className="max-w-4xl text-sm text-text-secondary">
        {t(`network.admin.help.${view}`)}
      </p>
      <NetworkListFilters values={values} change={change}>
        {view === "addresses" && (
          <NetworkAddressFilter
            value={addressFilter}
            onChange={(value) =>
              change("addressType", value === "all" ? "" : value)
            }
          />
        )}
      </NetworkListFilters>
      {query.isPending && <p role="status">{t("network.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-status-danger">
          {networkError(query.error, t)}
        </p>
      )}
      {query.data && (
        <>
          {view === "addresses" ? (
            <NetworkAddressList
              rows={query.data.items}
              filter={addressFilter}
              canEdit={canManageNodeNetwork(user?.permissions ?? [])}
              onEdit={(node, kind) => setEditing({ node, kind })}
              onPorts={onPorts}
              onManage={(node, address) =>
                setManagedAddress({ nodeId: node.id, address })
              }
            />
          ) : (
            <NetworkNodesTable
              rows={query.data.items}
              diagnostics={view === "diagnostics"}
              canEdit={canManageNodeNetwork(user?.permissions ?? [])}
              onEdit={(node) =>
                node.addresses !== undefined
                  ? setManagedAddress({
                      nodeId: node.id,
                      address:
                        node.addresses.find((address) => address.isDefault) ??
                        node.addresses[0],
                    })
                  : setEditing({ node, kind: "connection" })
              }
              onPorts={onPorts}
            />
          )}
          <ListPagination
            {...query.data}
            busy={query.isFetching}
            onPage={(page) => change("page", String(page))}
          />
        </>
      )}
      {selectedEditor &&
        !managedAddress &&
        (selectedEditor.node.addresses !== undefined ? (
          <NodeAddressManager
            initialNodeId={selectedEditor.node.id}
            address={
              selectedEditor.node.addresses.find(
                (address) => address.isDefault,
              ) ?? selectedEditor.node.addresses[0]
            }
            onClose={closeEditor}
          />
        ) : (
          <NodeAddressEditor
            key={`${selectedEditor.node.id}-${selectedEditor.kind}`}
            node={selectedEditor.node}
            initialKind={selectedEditor.kind}
            onClose={closeEditor}
          />
        ))}
      {managedAddress && (
        <NodeAddressManager
          initialNodeId={managedAddress.nodeId}
          address={managedAddress.address}
          onClose={() => setManagedAddress(null)}
        />
      )}
    </div>
  );
}
