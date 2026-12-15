import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Modal } from "@/shared/ui/dialog/Modal";
import { systemOperationsApi } from "../api/operations.api";
import type { SystemTaskSummary } from "@shared/types";
export function SystemOperationsPanel({
  section,
  sessionKey,
  permissions,
}: {
  section: "mail" | "backups";
  sessionKey: string;
  permissions: readonly string[];
}) {
  const { t, i18n } = useTranslation(),
    label = (key: string) => t(`adminSettings.operations.${key}`);
  const backups = useQuery({
    queryKey: ["system-backups", sessionKey],
    queryFn: ({ signal }) => systemOperationsApi.backups(signal),
    enabled: section === "backups",
    retry: false,
    gcTime: 0,
    refetchInterval: section === "backups" ? 10000 : false,
  });
  const mail = useQuery({
    queryKey: ["system-mail", sessionKey],
    queryFn: ({ signal }) => systemOperationsApi.mail(signal),
    enabled: section === "mail",
    retry: false,
    gcTime: 0,
    refetchInterval: section === "mail" ? 10000 : false,
  });
  const [action, setAction] = useState<{
      type: "create" | "verify" | "download" | "testMail";
      id?: string;
    } | null>(null),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [queued, setQueued] = useState(false);
  const execute = async () => {
    if (!action) return;
    setBusy(true);
    setError(false);
    try {
      if (action.type === "create") await systemOperationsApi.create(password);
      else if (action.type === "testMail")
        await systemOperationsApi.testMail(password);
      else if (action.type === "download")
        await systemOperationsApi.download(action.id!, password);
      else await systemOperationsApi.verify(action.id!, password);
      setQueued(action.type !== "download");
      setAction(null);
      setPassword("");
      if (section === "backups") await backups.refetch();
      else await mail.refetch();
    } catch {
      setError(true);
      setPassword("");
    } finally {
      setBusy(false);
    }
  };
  const items: SystemTaskSummary[] =
    section === "backups"
      ? (backups.data?.items ?? [])
      : (mail.data?.items ?? []);
  const ready =
    section === "backups" ? backups.data?.readiness.ready : mail.data?.ready;
  const pendingBackup = items.some(
    (item) =>
      item.kind === "PANEL_BACKUP" &&
      ["PENDING", "RUNNING"].includes(item.status),
  );
  return (
    <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5">
      <h2 className="text-xl font-semibold">
        {label(section === "backups" ? "backupOperations" : "mailTest")}
      </h2>
      <p className="text-sm leading-6 text-text-secondary">
        {label(section === "backups" ? "backupScope" : "mailTestHelp")}
      </p>
      <p className={ready ? "text-status-success" : "text-status-warning"}>
        {label(ready ? "ready" : "setupRequired")}
      </p>
      {!ready && (
        <p className="text-sm text-text-secondary">
          {label(section === "backups" ? "backupSetup" : "mailSetup")}
        </p>
      )}
      {section === "backups" && backups.data?.storage && (
        <div
          className="grid gap-3 rounded-xl border border-border-subtle bg-background p-4 sm:grid-cols-3"
          aria-label={label("storage")}
        >
          <p>
            {label("manual")}{" "}
            <strong>
              {backups.data.storage.manualCount} /{" "}
              {backups.data.storage.manualLimit}
            </strong>
          </p>
          <p>
            {label("automatic")}{" "}
            <strong>
              {backups.data.storage.automaticCount} /{" "}
              {backups.data.storage.automaticLimit}
            </strong>
          </p>
          <p>
            {label("storage")}{" "}
            <strong>
              {(backups.data.storage.usedBytes / 1048576).toFixed(1)} MiB /{" "}
              {backups.data.storage.limitBytes === null
                ? t("adminSettings.overview.unlimited")
                : `${Math.round(backups.data.storage.limitBytes / 1048576)} MiB`}
            </strong>
          </p>
        </div>
      )}
      {section === "backups" &&
        backups.data?.storage?.limitBytes != null &&
        backups.data.storage.usedBytes >= backups.data.storage.limitBytes && (
          <p role="status" className="text-sm text-status-warning">
            {label("errors.BACKUP_STORAGE_LIMIT")}
          </p>
        )}
      {(section === "backups"
        ? permissions.includes("backup:create")
        : permissions.includes("mail:manage")) && (
        <button
          type="button"
          disabled={
            !ready ||
            (section === "backups" &&
              (pendingBackup ||
                (backups.data?.storage?.limitBytes != null &&
                  backups.data.storage.usedBytes >=
                    backups.data.storage.limitBytes)))
          }
          className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
          onClick={() => {
            setError(false);
            setAction({ type: section === "backups" ? "create" : "testMail" });
          }}
        >
          {label(section === "backups" ? "create" : "testMail")}
        </button>
      )}
      {(backups.isError || mail.isError) && (
        <p role="alert" className="text-status-danger">
          {label("error")}
        </p>
      )}
      {queued && (
        <p role="status" className="text-sm text-status-success">
          {label("queued")}
        </p>
      )}
      <ul className="space-y-3">
        {items.map((item) => (
          <li
            key={item.id}
            className="space-y-3 rounded-xl border border-border-subtle p-4 text-sm"
          >
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-semibold">
                {label(
                  item.kind === "BACKUP_VERIFY"
                    ? "verify"
                    : item.kind === "PANEL_BACKUP"
                      ? "backups"
                      : "mailTest",
                )}
              </span>
              {item.source && (
                <span className="rounded-lg border border-primary/30 bg-primary/10 px-2 py-1 text-xs text-primary">
                  {label(item.source)}
                </span>
              )}
              <span
                className={
                  item.status === "FAILED"
                    ? "text-status-danger"
                    : item.status === "SUCCEEDED"
                      ? "text-status-success"
                      : "text-status-warning"
                }
              >
                {label(`status${item.status}`)}
              </span>
            </div>
            <p className="text-xs text-text-secondary">
              {new Date(item.createdAt).toLocaleString(i18n.language)} ·{" "}
              {item.id}
            </p>
            {item.kind === "PANEL_BACKUP" && item.source && (
              <span className="inline-flex rounded-lg border border-primary/20 bg-primary/10 px-2 py-1 text-xs text-primary">
                {label(item.source)}
              </span>
            )}
            {item.result?.bytes && (
              <p>{(item.result.bytes / 1048576).toFixed(2)} MiB</p>
            )}
            {item.errorCode && (
              <p className="text-status-danger">
                {label(`errors.${item.errorCode}`)}
              </p>
            )}
            {item.result?.deleted && (
              <p className="text-xs text-text-secondary">
                {label("removedByRetention")}
              </p>
            )}
            {item.kind === "PANEL_BACKUP" &&
              item.status === "SUCCEEDED" &&
              !item.result?.deleted && (
                <div className="flex gap-3">
                  {(["download", "verify"] as const)
                    .filter((type) =>
                      permissions.includes(
                        type === "download"
                          ? "backup:download"
                          : "backup:restore",
                      ),
                    )
                    .map((type) => (
                      <button
                        key={type}
                        type="button"
                        className="rounded-lg border border-border-subtle px-3 py-2 text-primary"
                        onClick={() => {
                          setError(false);
                          setAction({ type, id: item.id });
                        }}
                      >
                        {label(type)}
                      </button>
                    ))}
                </div>
              )}
          </li>
        ))}
      </ul>
      {section === "backups" && (
        <p className="text-sm leading-6 text-text-secondary">
          {label("restoreHelp")}
        </p>
      )}
      <Modal
        open={!!action}
        title={label(action?.type ?? "create")}
        description={label("confirmationHelp")}
        busy={busy}
        onClose={() => {
          setAction(null);
          setPassword("");
        }}
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void execute();
          }}
        >
          <label className="block space-y-2 text-sm">
            {t("adminSettings.configuration.confirmPassword")}
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-border-subtle bg-background p-3"
            />
          </label>
          {error && (
            <p role="alert" className="text-status-danger">
              {label("error")}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || !password}
            className="rounded-xl bg-primary px-4 py-2 text-white disabled:opacity-40"
          >
            {t("common.confirm")}
          </button>
        </form>
      </Modal>
    </section>
  );
}
