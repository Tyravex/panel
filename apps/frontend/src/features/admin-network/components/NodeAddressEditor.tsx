import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { AdminNetworkNode, NodeDomainEndpointInput } from "@shared/types";
import { NodeConnectionForm } from "@/features/node-network/components/NodeConnectionForm";
import { NodeDomainEndpointForm } from "@/features/domains/components/NodeDomainEndpointForm";
import { networkApi } from "@/features/node-network/network.api";
import { networkError } from "@/features/node-network/networkError";
import { domainsApi } from "@/features/domains/api/domainsApi";
import { Modal } from "@/shared/ui/dialog/Modal";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import {
  addressKinds,
  parseAddressFilter,
  type AddressKind,
} from "../config/addressOptions";

export function NodeAddressEditor({
  node,
  onClose,
  initialKind = "connection",
}: {
  node: AdminNetworkNode;
  onClose: () => void;
  initialKind?: AddressKind;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [mode, setMode] = useState<AddressKind>(initialKind);
  const [dirty, setDirty] = useState(false);
  const guard = useUnsavedChanges(dirty);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  async function save(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      await Promise.all([
        client.invalidateQueries({ queryKey: ["admin-network"] }),
        client.invalidateQueries({ queryKey: ["node-network", node.id] }),
        client.invalidateQueries({
          queryKey: ["node-domain-endpoint", node.id],
        }),
        client.invalidateQueries({ queryKey: ["service-network"] }),
        client.invalidateQueries({ queryKey: ["service-domains"] }),
        client.invalidateQueries({ queryKey: ["user-services"] }),
        client.invalidateQueries({
          queryKey: ["service-installation-readiness"],
        }),
      ]);
      guard.markSaved();
      setDirty(false);
      onClose();
    } catch (reason) {
      setError(networkError(reason, t));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      title={t("network.admin.editAddresses")}
      description={node.name}
      busy={busy}
      onClose={() => guard.requestAction(onClose)}
    >
      <div
        className="space-y-4"
        onChangeCapture={(event) => {
          if (
            event.target instanceof HTMLElement &&
            event.target.closest("form")
          )
            setDirty(true);
        }}
      >
        <label className="block space-y-2 text-sm">
          <span>{t("network.admin.addressType")}</span>
          <select
            value={mode}
            disabled={busy}
            onChange={(event) => {
              const kind = parseAddressFilter(event.target.value);
              if (kind === "all" || kind === mode) return;
              guard.requestAction(() => {
                setDirty(false);
                setMode(kind);
                setError(null);
              });
            }}
            className="block w-full rounded-xl border border-border-subtle bg-background p-3"
          >
            {addressKinds.map((kind) => (
              <option key={kind} value={kind}>
                {t(`network.admin.addressKind.${kind}`)}
              </option>
            ))}
          </select>
        </label>
        {error && (
          <p role="alert" className="text-status-danger">
            {error}
          </p>
        )}
        {mode === "connection" ? (
          <NodeConnectionForm
            key={mode}
            host={node.connectionHost}
            busy={busy}
            canEdit
            onSave={(host) => void save(() => networkApi.host(node.id, host))}
          />
        ) : (
          <NodeDomainEndpointForm
            key={mode}
            node={node}
            activeField={mode}
            busy={busy}
            canEdit
            onSave={(value: NodeDomainEndpointInput) =>
              void save(() => domainsApi.endpoint(node.id, value))
            }
          />
        )}
      </div>
    </Modal>
  );
}
