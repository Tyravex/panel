import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { NodeAddressInput, NodeAddressView } from "@shared/types";
import { Modal } from "@/shared/ui/dialog/Modal";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { networkError } from "@/features/node-network/networkError";
import { NetworkNodePicker } from "../components/NetworkNodePicker";
import { NodeAddressForm } from "./NodeAddressForm";
import { addressesApi } from "./addressesApi";

export function NodeAddressManager({
  initialNodeId,
  address,
  onClose,
}: {
  initialNodeId: string;
  address?: NodeAddressView;
  onClose: () => void;
}) {
  const { t } = useTranslation(),
    client = useQueryClient();
  const [nodeId, setNodeId] = useState(initialNodeId);
  const [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null),
    [confirmDelete, setConfirmDelete] = useState(false);
  const guard = useUnsavedChanges(dirty);
  async function action(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      guard.markSaved();
      setDirty(false);
      await Promise.all(
        [
          "admin-network",
          "node-network",
          "service-network",
          "service-minecraft",
          "service-domains",
          "user-services",
          "service-installation-readiness",
        ].map((key) => client.invalidateQueries({ queryKey: [key] })),
      );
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
      title={t(address ? "network.addresses.edit" : "network.addresses.add")}
      description={t("network.addresses.description")}
      busy={busy}
      onClose={() => guard.requestAction(onClose)}
    >
      <div className="space-y-5">
        {!address && (
          <NetworkNodePicker
            value={nodeId}
            required
            disabled={busy}
            onChange={(next) =>
              guard.requestAction(() => {
                setDirty(false);
                setNodeId(next);
              })
            }
          />
        )}
        {error && (
          <p role="alert" className="text-status-danger">
            {error}
          </p>
        )}
        {nodeId && (
          <NodeAddressForm
            key={`${nodeId}-${address?.id ?? "new"}`}
            initial={address}
            busy={busy}
            onDirtyChange={() => setDirty(true)}
            onSave={(value: NodeAddressInput) =>
              void action(() => addressesApi.save(nodeId, value, address?.id))
            }
          />
        )}
        {address && (
          <div className="border-t border-border-subtle pt-4">
            <p className="mb-3 text-xs text-text-secondary">
              {t("network.addresses.removeHelp")}
            </p>
            {confirmDelete ? (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-3 text-sm"
              >
                <span>{t("network.addresses.confirmRemove")}</span>
                <button
                  disabled={busy}
                  type="button"
                  className="rounded-lg border border-status-danger/30 px-3 py-2 text-status-danger"
                  onClick={() =>
                    void action(() => addressesApi.remove(nodeId, address.id))
                  }
                >
                  {t("common.delete")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDelete(false)}
                >
                  {t("common.cancel")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={
                  busy ||
                  !!(address.pools + address.allocations + address.reservations)
                }
                className="rounded-xl border border-status-danger/30 px-4 py-2 text-sm text-status-danger disabled:opacity-40"
                onClick={() => setConfirmDelete(true)}
              >
                {t("network.addresses.remove")}
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
