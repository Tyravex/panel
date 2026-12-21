import type { ServiceBackupStorage } from "@shared/types";
import { useTranslation } from "react-i18next";
import { serviceNumber } from "@/features/services/lib/serviceFormatting";

export function BackupStorageSummary({
  storage,
}: {
  storage: ServiceBackupStorage;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const size = (bytes: number) =>
    `${serviceNumber(bytes / 1048576, language, 2)} MiB`;
  // Physical bytes also include repository indexes and retained archive backups.
  // Only present savings when they are positive; this is not a deduplication ratio.
  const saved = Math.max(0, storage.logicalBytes - storage.storedBytes);
  return (
    <div className="space-y-2 rounded-xl border border-border-subtle bg-surface-alt/40 p-3">
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {(
          [
            ["logical", storage.logicalBytes],
            ["physical", storage.storedBytes],
            ["saved", saved],
            ["temporary", storage.exportBytes],
          ] as const
        ).map(([key, bytes]) => (
          <div key={key}>
            <dt className="text-xs text-text-secondary">
              {t(`services.live.backupStorage.${key}`)}
            </dt>
            <dd className="mt-1 font-medium tabular-nums">{size(bytes)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs leading-5 text-text-secondary">
        {t("services.live.backupStorage.accountingNote")}
      </p>
    </div>
  );
}
