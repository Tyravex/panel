import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/app/store/auth.store";
import { workspaceError } from "@/features/services/workspace/lib/workspaceError";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { invalidateBotIdentityQueries } from "@/features/services/identity/hooks/botIdentityQueryPolicy";
import type { UploadTransfer } from "../types/file-transfer.types";
export interface RuntimeFileTask {
  name: string;
  run: (progress: (loaded: number, total: number) => void) => Promise<unknown>;
  onSuccess?: (result: unknown) => void;
  network?: boolean;
}
export function useRuntimeFileQueue(serviceId: string) {
  const { t } = useTranslation();
  const client = useQueryClient();

  const lock = useRef(false);
  const counter = useRef(0);
  const epoch = useRef(0);
  const ownerId = useAuthStore((state) => state.user?.id);
  const session = useAuthStore((state) => state.sessionVersion);
  const [busy, setBusy] = useScopedState([serviceId, ownerId, session], false);
  const [transfers, setTransfers] = useScopedState<UploadTransfer[]>(
    [serviceId, ownerId, session],
    [],
  );
  const [open, setOpen] = useScopedState([serviceId, ownerId, session], false);
  const [error, setError] = useScopedState([serviceId, ownerId, session], "");
  useEffect(() => {
    const ticket = ++epoch.current;
    lock.current = false;

    return () => {
      epoch.current = ticket + 1;
    };
  }, [serviceId, ownerId, session]);
  async function execute(tasks: RuntimeFileTask[]) {
    if (lock.current || !tasks.length) return false;
    if (tasks.length > 1000) {
      setError(t("services.filesV2.limit"));
      return false;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    setOpen(true);
    let failures = 0;
    // Scope callbacks to this service and login; a completed old upload must not update a new workspace.
    const ticket = epoch.current;
    const actor = useAuthStore.getState();
    const current = () =>
      epoch.current === ticket &&
      useAuthStore.getState().user?.id === actor.user?.id &&
      useAuthStore.getState().sessionVersion === actor.sessionVersion;
    const items = tasks.map((task) => ({
      id: `${serviceId}-${++counter.current}`,
      task,
    }));
    setTransfers((previous) => [
      ...previous.slice(-100),
      ...items.map(({ id, task }) => ({
        id,
        name: task.name,
        progress: 0,
        state: "queued" as const,
      })),
    ]);
    const update = (id: string, patch: Partial<UploadTransfer>) => {
      if (current())
        setTransfers((previous) =>
          previous.map((item) =>
            item.id === id ? { ...item, ...patch } : item,
          ),
        );
    };
    try {
      for (let index = 0; index < items.length; index++) {
        if (!current()) break;
        const { id, task } = items[index];
        update(id, {
          state: "uploading",
          indeterminate: !task.network,
          detail: t(
            task.network
              ? "services.filesV2.sending"
              : "services.filesV2.processing",
          ),
        });
        try {
          const result = await task.run((loaded, total) =>
            update(id, {
              progress: total
                ? Math.min(100, Math.round((loaded / total) * 100))
                : 0,
              // Sending all bytes is not completion: wait for the server to confirm the operation.
              indeterminate: total > 0 && loaded >= total,
              detail: t(
                total > 0 && loaded >= total
                  ? "services.filesV2.confirming"
                  : "services.filesV2.sending",
              ),
            }),
          );
          if (current()) {
            task.onSuccess?.(result);
            update(id, {
              state: "complete",
              progress: 100,
              indeterminate: false,
              detail: t("services.filesV2.completed"),
            });
          }
        } catch (reason) {
          failures++;
          const detail = workspaceError(reason, t);
          update(id, { state: "error", indeterminate: false, detail });
          if (current()) setError(detail);
          if (
            /WORKSPACE_OUTCOME_UNKNOWN|WORKSPACE_TIMEOUT/.test(
              getApiErrorMessage(reason),
            )
          ) {
            // Later file operations may depend on this result; stop the batch instead of guessing or retrying.
            for (const item of items.slice(index + 1))
              update(item.id, {
                state: "error",
                detail: t("services.filesV2.notStarted"),
              });
            break;
          }
        }
      }
    } finally {
      if (current()) {
        lock.current = false;
        setBusy(false);
        await Promise.allSettled([
          invalidateBotIdentityQueries(client, serviceId),
          client.invalidateQueries({ queryKey: ["runtime-files", serviceId] }),
          client.invalidateQueries({
            queryKey: ["minecraft-tools", serviceId],
          }),
          client.invalidateQueries({
            queryKey: ["service-software", serviceId],
          }),
          client.invalidateQueries({
            queryKey: ["service-installation-readiness"],
          }),
        ]);
      }
    }
    return failures === 0 && current();
  }
  return {
    transfers,
    open,
    setOpen,
    busy,
    error,
    setError,
    execute,
    clearFinished: () =>
      setTransfers((previous) =>
        previous.filter(
          (item) => item.state === "queued" || item.state === "uploading",
        ),
      ),
    removeTransfer: (id: string) =>
      setTransfers((previous) => previous.filter((item) => item.id !== id)),
  };
}
