import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PanelResetProgress } from "@shared/types";
import { resetApi } from "./reset.api";

export function ResetProgress({
  id,
  receipt,
}: {
  id: string;
  receipt: string;
}) {
  const { t } = useTranslation();
  const [progress, setProgress] = useState<PanelResetProgress>();
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const value = await resetApi.progress(id, receipt, controller.signal);
        if (controller.signal.aborted) return;
        setProgress(value);
        setWaiting(false);
        if (["RESET_DONE", "RESET_FAILED"].includes(value.status)) return;
      } catch {
        if (!controller.signal.aborted) setWaiting(true);
      }
      if (!controller.signal.aborted)
        timer = setTimeout(() => void poll(), 2000);
    };
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, receipt]);
  const finished = progress?.status === "RESET_DONE",
    failed = progress?.status === "RESET_FAILED";
  return (
    <section
      className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6"
      aria-live="polite"
    >
      <h2 className="text-lg font-semibold">
        {t(
          finished
            ? "panelReset.completed"
            : failed
              ? "panelReset.failed"
              : "panelReset.inProgress",
        )}
      </h2>
      <p className="text-sm text-text-secondary">
        {t(`panelReset.phases.${progress?.phase ?? "STOPPING"}`)}
      </p>
      {waiting && (
        <p className="text-sm text-amber-400">{t("panelReset.waiting")}</p>
      )}
      {progress?.errorCode && (
        <p
          className={`text-sm ${progress.errorCode === "RESET_PLUGIN_CLEANUP_PENDING" ? "text-amber-300" : "text-red-400"}`}
        >
          {t(`panelReset.errors.${progress.errorCode}`, {
            defaultValue: t("panelReset.genericError"),
          })}
        </p>
      )}
      {progress?.backupId && (
        <p className="break-all text-sm">
          {t("panelReset.backupReceipt", { id: progress.backupId })}
        </p>
      )}
      <p className="font-mono text-xs text-text-secondary">{id}</p>
      {(finished || failed) && (
        <a
          className="inline-flex rounded-xl bg-primary px-4 py-2 text-sm text-white"
          href={finished && progress.mode === "full" ? "/setup" : "/login"}
        >
          {t(
            finished && progress.mode === "full"
              ? "panelReset.goSetup"
              : "panelReset.goLogin",
          )}
        </a>
      )}
      {finished && progress.mode === "full" && (
        <p className="text-sm text-text-secondary">{t("panelReset.newCode")}</p>
      )}
    </section>
  );
}
