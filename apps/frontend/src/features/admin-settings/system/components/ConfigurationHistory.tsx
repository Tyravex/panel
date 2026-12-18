import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  upgradeConfiguration,
  type ConfigurationRecord,
  type ConfigurationRevision,
  type ConfigurationSection,
} from "@shared/types";
import { Modal } from "@/shared/ui/dialog/Modal";
import { formStyles } from "@/shared/ui/form/styles";
import { configurationApi } from "../api/configuration.api";
import { configurationChanges } from "../lib/configurationDiff";
import { ConfigurationChanges } from "./ConfigurationChanges";

export function ConfigurationHistory({
  section,
  sessionKey,
  canManage,
  onRestore,
  current,
  fields,
}: {
  section: ConfigurationSection;
  sessionKey: string;
  canManage: boolean;
  onRestore(value: unknown): void;
  current?: ConfigurationRecord;
  fields?: readonly string[];
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false),
    [page, setPage] = useState(1);
  const [comparison, setComparison] = useState<ConfigurationRevision | null>(
    null,
  );
  const query = useQuery({
    queryKey: ["configuration-history", sessionKey, section, page],
    queryFn: ({ signal }) => configurationApi.history(section, page, signal),
    enabled: open,
    retry: false,
    gcTime: 0,
  });
  let changes: ReturnType<typeof configurationChanges> = [],
    invalid = false;
  if (comparison && current) {
    try {
      const historical = upgradeConfiguration(
        section,
        comparison.value,
      ) as unknown as Record<string, unknown>;
      changes = configurationChanges(
        historical,
        current.value as unknown as Record<string, unknown>,
        fields,
      );
    } catch {
      invalid = true;
    }
  }
  return (
    <details
      className="rounded-2xl border border-border-subtle bg-surface p-4"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-sm font-semibold">
        {t("adminSettings.configuration.history")}
      </summary>
      <div className="mt-4 space-y-3">
        {query.isFetching && <p role="status">{t("common.loading")}</p>}
        {query.isError && (
          <p role="alert" className="text-rose-400">
            {t("adminSettings.configuration.error")}
          </p>
        )}
        {query.data?.map((revision) => (
          <article
            key={revision.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle p-3 text-sm"
          >
            <div className="min-w-0">
              <p className="font-semibold">
                {t("adminSettings.configuration.version", {
                  version: revision.version,
                })}
              </p>
              <p className="mt-1 break-words text-xs text-text-secondary">
                {revision.actorName} ·{" "}
                {new Date(revision.createdAt).toLocaleString(
                  i18n.resolvedLanguage,
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {current && (
                <button
                  type="button"
                  className={formStyles.secondary}
                  onClick={() => setComparison(revision)}
                >
                  {t("adminSettings.workspace.compareCurrent")}
                </button>
              )}
              {canManage && (
                <button
                  type="button"
                  className={formStyles.secondary}
                  onClick={() => onRestore(revision.value)}
                >
                  {t("adminSettings.configuration.restoreDraft")}
                </button>
              )}
            </div>
          </article>
        ))}
        {query.data?.length === 0 && (
          <p className="text-sm text-text-secondary">
            {t("adminSettings.configuration.noHistory")}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={page === 1 || query.isFetching}
            onClick={() => setPage((value) => value - 1)}
            className={formStyles.secondary}
          >
            {t("common.previous")}
          </button>
          <button
            type="button"
            disabled={query.isFetching || (query.data?.length ?? 0) < 20}
            onClick={() => setPage((value) => value + 1)}
            className={formStyles.secondary}
          >
            {t("common.next")}
          </button>
        </div>
      </div>
      <Modal
        open={!!comparison}
        title={t("adminSettings.workspace.compareCurrent")}
        description={t("adminSettings.workspace.comparisonHelp", {
          before: comparison?.version,
          after: current?.version,
        })}
        onClose={() => setComparison(null)}
      >
        {invalid ? (
          <p role="alert" className="text-sm text-status-danger">
            {t("adminSettings.configuration.invalid")}
          </p>
        ) : (
          <ConfigurationChanges changes={changes} />
        )}
      </Modal>
    </details>
  );
}
