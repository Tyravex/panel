import { useTranslation } from "react-i18next";
import type { SoftwareOperationSummary } from "@shared/types";
export function SoftwareOperationProgress({
  operation,
}: {
  operation: SoftwareOperationSummary;
}) {
  const { t } = useTranslation();
  const failed =
    operation.status === "FAILED" || operation.status === "UNKNOWN";
  return (
    <div
      role="status"
      className={`rounded-xl border p-4 ${failed ? "border-rose-400/30 bg-rose-400/5" : "border-primary/30 bg-primary/5"}`}
    >
      <p>
        {t(`services.software.status.${operation.status}`)} ·{" "}
        {!failed && <>{operation.progress}% · </>}
        {t(`services.software.phases.${operation.phase}`, {
          defaultValue: t("services.software.executing"),
        })}
      </p>
      {!failed && (
        <progress
          className="mt-3 h-2 w-full accent-primary"
          value={operation.progress}
          max={100}
          aria-label={t("services.software.executing")}
        />
      )}
      <p className="mt-2 text-sm text-text-secondary">
        {t(
          failed
            ? "services.software.recoveryHelp"
            : "services.software.activeHelp",
        )}
      </p>
    </div>
  );
}
