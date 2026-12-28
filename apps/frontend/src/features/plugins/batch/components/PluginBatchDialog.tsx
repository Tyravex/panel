import { useCallback, useEffect, useRef, useState } from "react";
import { Modal } from "@/shared/ui/dialog/Modal";
import { usePluginManagementTranslation } from "../../i18n/pluginManagement";
import { batchTargetState, targetCompleted } from "../api/batchOperations";
import { runPluginBatch } from "../model/runBatch";
import { preparePluginBatch } from "../model/prepareBatch";
import type { PluginBatchRow, PluginBatchTarget } from "../model/types";
import { PluginBatchRows } from "./PluginBatchRows";

export function PluginBatchDialog({
  targets,
  permitted,
  onBusy,
  onChanged,
  onClose,
}: {
  targets: PluginBatchTarget[];
  permitted(): boolean;
  onBusy(busy: boolean): void;
  onChanged(): Promise<void>;
  onClose(): void;
}) {
  const { t } = usePluginManagementTranslation();
  const [rows, setRows] = useState<PluginBatchRow[]>(() =>
    targets.map((target) => ({ target, status: "pending" })),
  );
  const [preparing, setPreparing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const mounted = useRef(true),
    running = useRef(false),
    stop = useRef(false);
  const latest = useRef(permitted);
  const requests = useRef<AbortController | null>(null);
  const publish = useCallback((index: number, row: PluginBatchRow) => {
    if (mounted.current)
      setRows((current) =>
        current.map((item, position) => (position === index ? row : item)),
      );
  }, []);
  useEffect(() => {
    latest.current = permitted;
  }, [permitted]);
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    requests.current = controller;
    void preparePluginBatch(
      targets.map((target) => ({ target, status: "pending" })),
      () => mounted.current && latest.current(),
      publish,
      controller.signal,
    ).finally(() => {
      if (!controller.signal.aborted) setPreparing(false);
    });
    return () => {
      controller.abort();
      requests.current?.abort();
      mounted.current = false;
      stop.current = true;
    };
  }, [targets, publish]);
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);
  const run = async (retry = false) => {
    if (running.current || preparing || !latest.current()) return;
    running.current = true;
    stop.current = false;
    setBusy(true);
    onBusy(true);
    setStarted(true);
    const controller = new AbortController();
    requests.current = controller;
    try {
      const input = [...rows];
      if (retry)
        await preparePluginBatch(
          input,
          () => mounted.current && !stop.current && latest.current(),
          (index, row) => {
            input[index] = row;
            publish(index, row);
          },
          controller.signal,
        );
      // Failed previews have no mutation plan. Keep them failed until an explicit retry can prepare them.
      const runnable = input.map((row) =>
        row.status === "failed"
          ? { ...row, status: "cancelled" as const }
          : row,
      );
      await runPluginBatch(
        runnable,
        () => mounted.current && !stop.current && latest.current(),
        publish,
        controller.signal,
      );
      if (mounted.current && latest.current())
        await onChanged().catch(() => undefined);
    } finally {
      running.current = false;
      if (mounted.current) {
        setBusy(false);
        onBusy(false);
      }
    }
  };
  const reconcile = async () => {
    if (running.current || !latest.current()) return;
    running.current = true;
    stop.current = false;
    setBusy(true);
    onBusy(true);
    const controller = new AbortController();
    requests.current = controller;
    try {
      for (const [index, row] of rows.entries())
        if (
          row.status === "unknown" &&
          mounted.current &&
          !stop.current &&
          latest.current()
        ) {
          try {
            if (
              targetCompleted(
                row.target,
                await batchTargetState(row.target, controller.signal),
              )
            )
              publish(index, { ...row, status: "succeeded", error: undefined });
          } catch {
            /* An uncertain result is not permission to resend a mutation. */
          }
        }
      if (mounted.current && latest.current())
        await onChanged().catch(() => undefined);
    } finally {
      running.current = false;
      if (mounted.current) {
        setBusy(false);
        onBusy(false);
      }
    }
  };
  const retryChecks = async () => {
    if (running.current || preparing || !latest.current()) return;
    running.current = true;
    setPreparing(true);
    onBusy(true);
    const controller = new AbortController();
    requests.current = controller;
    try {
      await preparePluginBatch(
        rows.map((row) =>
          row.status === "failed" ? row : { ...row, status: "cancelled" },
        ),
        () => mounted.current && latest.current(),
        publish,
        controller.signal,
      );
    } finally {
      running.current = false;
      if (mounted.current) {
        setPreparing(false);
        onBusy(false);
      }
    }
  };
  return (
    <Modal
      open
      busy={busy}
      onClose={onClose}
      title={t(
        targets[0]?.action === "install" ? "batchInstall" : "batchUpdate",
      )}
    >
      <div className="space-y-4">
        <p className="text-sm text-text-secondary">
          {t(
            targets[0]?.action === "install"
              ? "batchInstallHelp"
              : "batchUpdateHelp",
          )}
        </p>
        <p className="text-xs text-text-secondary">{t("batchQueueHelp")}</p>
        <div aria-live="polite">
          <PluginBatchRows rows={rows} />
        </div>
        {preparing && <p role="status">{t("batchPreparing")}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40"
          >
            {t("batchClose")}
          </button>
          {busy && (
            <button
              type="button"
              onClick={() => {
                stop.current = true;
              }}
              className="rounded-lg border border-border-subtle px-3 py-2 text-sm"
            >
              {t("batchStop")}
            </button>
          )}
          {!started && (
            <button
              type="button"
              disabled={
                busy ||
                preparing ||
                !rows.some((row) => row.status === "pending")
              }
              onClick={() => void run()}
              className="rounded-lg bg-primary px-3 py-2 text-sm text-white disabled:opacity-40"
            >
              {t("batchConfirm")}
            </button>
          )}
          {!started && rows.some((row) => row.status === "failed") && (
            <button
              type="button"
              disabled={busy || preparing}
              onClick={() => void retryChecks()}
              className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40"
            >
              {t("batchRetryChecks")}
            </button>
          )}
          {started && rows.some((row) => row.status === "failed") && (
            <button
              type="button"
              disabled={busy || preparing}
              onClick={() => void run(true)}
              className="rounded-lg border border-primary px-3 py-2 text-sm text-primary disabled:opacity-40"
            >
              {t("batchRetry")}
            </button>
          )}
          {rows.some((row) => row.status === "unknown") && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void reconcile()}
              className="rounded-lg border border-border-subtle px-3 py-2 text-sm"
            >
              {t("batchReconcile")}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
