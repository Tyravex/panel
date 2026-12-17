import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { isAxiosError } from "axios";
import type { PanelUpdatePlan, PanelUpdateInstallation } from "@shared/types";
import { useAuthStore } from "@/app/store/auth.store";
import { Modal } from "@/shared/ui/dialog/Modal";
import { panelUpdatesApi } from "../api/panelUpdates.api";
import { usePanelInstaller } from "../hooks/usePanelInstaller";
import { PanelExecutorHelp } from "./PanelExecutorHelp";
import { PanelDeploymentCenter } from "./PanelDeploymentCenter";
import { temporaryDisconnect } from "../model/deployment-state";
import { prepareRecoveryPage } from "../model/offline-recovery";
import { operationStatusKey, operationTone } from "../model/presentation";

export function PanelUpdateInstaller({
  version,
  historyOnly = false,
  workflowOnly = false,
}: {
  version?: string;
  historyOnly?: boolean;
  workflowOnly?: boolean;
}) {
  const { t, i18n } = useTranslation(),
    user = useAuthStore((state) => state.user);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<PanelUpdatePlan | null>(null),
    [password, setPassword] = useState(""),
    [migrations, setMigrations] = useState(false),
    [preview, setPreview] = useState(false);
  const query = usePanelInstaller();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    // A reviewed plan can expire while the installer or confirmation dialog is idle.
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const canManage =
    user?.permissions?.includes("settings:manage") &&
    user.permissions.includes("system:manage");
  const canInstall = canManage && user?.permissions?.includes("backup:create");
  const active = query.data?.operations.some((row) =>
    ["PENDING", "RUNNING", "UNKNOWN"].includes(row.status),
  );
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      const result = await action();
      query.track?.(result as PanelUpdateInstallation);
      setSelected(null);
      setPassword("");
      await query.refetch();
    } catch (cause) {
      const code = isAxiosError(cause) ? cause.response?.data?.message : null;
      setError(
        typeof code === "string" && /^[A-Z_]{1,100}$/.test(code)
          ? code
          : "UPDATE_FAILED",
      );
      setPassword("");
    } finally {
      setBusy(false);
    }
  };
  const deployment = query.data?.operations.find(
    (row) => row.operation === "INSTALL",
  );
  return (
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5">
      <h2 className="text-lg font-semibold">
        {t(
          historyOnly
            ? "panelUpdates.installer.history"
            : "panelUpdates.installer.title",
        )}
      </h2>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && !query.reconnecting && (
        <p role="alert" className="text-rose-400">
          {t("common.error")}
        </p>
      )}
      {deployment && !historyOnly && !workflowOnly && (
        <PanelDeploymentCenter
          row={deployment}
          reconnecting={query.reconnecting}
        />
      )}
      {!historyOnly && query.data && (
        <>
          {!workflowOnly && <PanelExecutorHelp status={query.data.executor} />}
          <p className="text-sm text-text-secondary">
            {t("panelUpdates.installer.packageHelp")}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="rounded-xl border border-border-subtle px-4 py-2 text-sm disabled:opacity-40"
              disabled={
                !version ||
                !canManage ||
                !query.data.executor.available ||
                active ||
                busy
              }
              onClick={() => void run(() => panelUpdatesApi.download(version!))}
            >
              {t("panelUpdates.installer.download")}
            </button>
            <button
              type="button"
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              disabled={
                !version ||
                !canManage ||
                !query.data.executor.available ||
                active ||
                busy
              }
              onClick={() => void run(() => panelUpdatesApi.plan(version!))}
            >
              {t("panelUpdates.installer.plan")}
            </button>
          </div>
        </>
      )}
      {error && !selected && (
        <p role="alert" className="text-sm text-rose-400">
          {t(`panelUpdates.installErrors.${error}`, {
            defaultValue: t("panelUpdates.installErrors.UPDATE_FAILED"),
          })}
        </p>
      )}
      {query.data?.operations
        .filter((row) =>
          workflowOnly
            ? row.operation !== "INSTALL" && row.version === version
            : historyOnly || row.id !== deployment?.id,
        )
        .map((row) => (
          <article
            key={row.id}
            className="space-y-2 rounded-xl border border-border-subtle p-4 text-sm"
          >
            <div className="flex flex-wrap justify-between gap-3">
              <strong>
                {t(`panelUpdates.installer.operations.${row.operation}`)} ·{" "}
                {row.version}
              </strong>
              <span
                className={`rounded-lg border px-2 py-1 text-xs ${operationTone(row)}`}
              >
                {t(operationStatusKey(row))}
              </span>
            </div>
            <p className="text-text-secondary">
              {new Date(row.createdAt).toLocaleString(i18n.resolvedLanguage)} ·{" "}
              {t(`panelUpdates.installer.phases.${row.phase}`, {
                defaultValue: row.phase,
              })}
            </p>
            {row.status === "RUNNING" && (
              <progress
                value={row.progress}
                max={100}
                className="w-full accent-primary"
              />
            )}
            {row.error && (
              <p className="text-amber-300">
                {t(`panelUpdates.installErrors.${row.error}`, {
                  defaultValue: t("panelUpdates.installErrors.UPDATE_FAILED"),
                })}
              </p>
            )}
            {row.backupId && (
              <p className="text-text-secondary">
                {t("panelUpdates.installer.safetyBackup")}:{" "}
                <code>{row.backupId}</code> ·{" "}
                <Link
                  to="/admin/settings/system/backups"
                  className="text-primary underline"
                >
                  {t("panelUpdates.installer.openBackups")}
                </Link>
              </p>
            )}
            {!historyOnly && row.plan && row.plan.version === version && (
              <>
                <p>
                  {t("panelUpdates.installer.planSummary", {
                    from: row.plan.previousVersion,
                    to: row.plan.version,
                    count: row.plan.pendingMigrations.length,
                  })}
                </p>
                <button
                  type="button"
                  className="rounded-xl border border-primary/40 px-4 py-2 text-primary disabled:opacity-40"
                  disabled={
                    !canInstall ||
                    active ||
                    busy ||
                    row.plan.expiresAt <= now
                  }
                  onClick={() => {
                    setSelected(row.plan);
                    setMigrations(false);
                    setPreview(false);
                    setPassword("");
                  }}
                >
                  {t("panelUpdates.installer.review")}
                </button>
              </>
            )}
          </article>
        ))}
      {query.data?.operations.length === 0 && (
        <p className="text-sm text-text-secondary">
          {t("panelUpdates.installer.empty")}
        </p>
      )}
      <Modal
        open={!!selected}
        title={t("panelUpdates.installer.review")}
        busy={busy}
        onClose={() => {
          setSelected(null);
          setPassword("");
        }}
      >
        {selected && (
          <div className="space-y-4 text-sm">
            {error && (
              <p role="alert" className="text-rose-400">
                {t(`panelUpdates.installErrors.${error}`, {
                  defaultValue: t("panelUpdates.installErrors.UPDATE_FAILED"),
                })}
              </p>
            )}
            <p>
              {t("panelUpdates.installer.planSummary", {
                from: selected.previousVersion,
                to: selected.version,
                count: selected.pendingMigrations.length,
              })}
            </p>
            <p className="text-text-secondary">
              {t("panelUpdates.installer.backupHelp")}
            </p>
            {selected.pendingMigrations.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 p-4">
                <ul className="mb-3 space-y-1">
                  {selected.pendingMigrations.map((item) => (
                    <li key={item.name}>
                      <code>{item.name}</code>
                    </li>
                  ))}
                </ul>
                <label className="flex gap-2">
                  <input
                    type="checkbox"
                    checked={migrations}
                    onChange={(event) => setMigrations(event.target.checked)}
                  />
                  {t("panelUpdates.installer.approveMigrations")}
                </label>
              </div>
            )}
            {selected.version.includes("-") && (
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={preview}
                  onChange={(event) => setPreview(event.target.checked)}
                />
                {t("panelUpdates.installer.approvePrerelease")}
              </label>
            )}
            <label className="block space-y-2">
              <span>{t("adminSettings.configuration.confirmPassword")}</span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-xl border border-border-subtle bg-background p-3"
              />
            </label>
            <button
              type="button"
              className="rounded-xl bg-primary px-4 py-2 font-semibold text-white disabled:opacity-40"
              disabled={
                busy ||
                selected.expiresAt <= now ||
                !password ||
                (selected.pendingMigrations.length > 0 && !migrations) ||
                (selected.version.includes("-") && !preview)
              }
              onClick={() =>
                void run(async () => {
                  await prepareRecoveryPage();
                  try {
                    return await panelUpdatesApi.install({
                      planId: selected.id,
                      planHash: selected.planHash,
                      confirmationPassword: password,
                      approveMigrations: migrations,
                      approvePrerelease: preview,
                    });
                  } catch (cause) {
                    // A lost POST response is ambiguous. Reconcile by GET; never replay installation.
                    if (temporaryDisconnect(cause)) {
                      query.track?.({
                        id: crypto.randomUUID(),
                        operation: "INSTALL",
                        version: selected.version,
                        previousVersion: selected.previousVersion,
                        status: "UNKNOWN",
                        phase: "RECONNECTING",
                        progress: 0,
                        error: null,
                        plan: null,
                        createdAt: new Date().toISOString(),
                        finishedAt: null,
                      });
                      setSelected(null);
                      setPassword("");
                      void query.refetch();
                      return;
                    }
                    throw cause;
                  }
                })
              }
            >
              {t("panelUpdates.installer.install")}
            </button>
          </div>
        )}
      </Modal>
    </section>
  );
}
