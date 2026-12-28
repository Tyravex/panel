import { useTranslation } from "react-i18next";
import type { ServiceTransferSummary } from "@shared/types";
import { serviceDate, serviceNumber } from "@/entities/service/lib/serviceFormatting";

export function TransferProgress({
  transfer,
  nodes,
  busy,
  onControl,
}: {
  transfer: ServiceTransferSummary;
  nodes: { id: string; name: string }[];
  busy: boolean;
  onControl: (action: "cancel" | "resume") => void;
}) {
  const { t, i18n } = useTranslation();
  const tr = (key: string) => t(`services.transfers.${key}`);
  const language = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const color =
    transfer.status === "COMPLETED"
      ? "text-emerald-300"
      : ["FAILED", "UNKNOWN"].includes(transfer.status)
        ? "text-amber-300"
        : "text-primary";
  return (
    <article className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4">
      <div className="flex flex-wrap justify-between gap-2">
        <h3 className="text-sm font-medium">
          {nodes.find((node) => node.id === transfer.targetNodeId)?.name ??
            transfer.targetNodeId}
        </h3>
        <span className={`text-xs ${color}`}>
          {tr(`statuses.${transfer.status}`)}
        </span>
      </div>
      <p className="text-sm">{tr(`phases.${transfer.phase}`)}</p>
      {transfer.totalBytes !== null && (
        <>
          <progress
            className="h-2 w-full accent-primary"
            value={transfer.copiedBytes}
            max={Math.max(1, transfer.totalBytes)}
            aria-label={tr("progress")}
          />
          <p className="text-xs text-text-secondary">
            {serviceNumber(transfer.copiedBytes / 1048576, language, 1)} /{" "}
            {serviceNumber(transfer.totalBytes / 1048576, language, 1)} MiB
          </p>
        </>
      )}
      {transfer.errorCode && (
        <p role="alert" className="text-sm text-amber-300">
          {t(`services.transfers.errors.${transfer.errorCode}`, {
            defaultValue: tr("unknownError"),
          })}
        </p>
      )}
      <p className="text-xs text-text-secondary">
        {serviceDate(transfer.createdAt, language)} · {transfer.id}
      </p>
      {transfer.status === "COMPLETED" && (
        <p className="text-sm text-emerald-300">{tr("completedNote")}</p>
      )}
      <div className="flex flex-wrap gap-2">
        {transfer.status === "UNKNOWN" && (
          <button
            className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40"
            disabled={busy}
            onClick={() => onControl("resume")}
          >
            {tr("resume")}
          </button>
        )}
        {!["COMPLETED", "CANCELLED", "FAILED"].includes(transfer.status) &&
          !transfer.cutoverAt && (
            <button
              className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40"
              disabled={busy || transfer.cancelRequested}
              onClick={() => onControl("cancel")}
            >
              {tr(transfer.cancelRequested ? "cancelling" : "cancel")}
            </button>
          )}
      </div>
    </article>
  );
}
