import { useEffect, useState } from "react";
import { FileCode2, Variable } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { useEnvironmentDraft } from "./hooks/useEnvironmentDraft";
import { EnvironmentVariablesPanel } from "./components/EnvironmentVariablesPanel";
import { EnvironmentFilePanel } from "./components/EnvironmentFilePanel";
import type { EnvironmentVariable, ServiceEnvironmentFormApi } from "./types";

export const ServiceEnvironmentForm = ({
  serviceId,
  api,
  variables = [],
  disabled = false,
  onEditingChange,
  onSaved,
}: {
  serviceId: string;
  api: ServiceEnvironmentFormApi;
  variables?: EnvironmentVariable[];
  disabled?: boolean;
  onEditingChange?: (blocked: boolean) => void;
  onSaved?: () => Promise<unknown> | void;
}) => {
  const { t } = useTranslation();
  const draft = useEnvironmentDraft(serviceId, api, variables, onSaved);
  const [tab, setTab] = useState<"variables" | "file">("variables");
  const [fileBlocked, setFileBlocked] = useState(false),
    [fileBusy, setFileBusy] = useState(false);
  const guard = useUnsavedChanges(false);
  const blocked =
    tab === "file" ? fileBlocked : draft.dirty || draft.busy || draft.loading;
  useEffect(() => {
    onEditingChange?.(blocked);
  }, [blocked, onEditingChange]);
  useEffect(() => () => onEditingChange?.(false), [onEditingChange]);
  const locked = disabled || draft.metadata?.editable === false;
  return (
    <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
      <header className="space-y-3 border-b border-border-subtle p-5">
        <div className="flex items-center gap-2">
          <Variable size={21} className="text-primary" />
          <h2 className="text-xl font-semibold">
            {t("services.environment.title")}
          </h2>
          <InfoTip label={t("services.environment.infoTitle")}>
            {t("services.environment.info")}
          </InfoTip>
        </div>
        <p className="text-sm text-text-secondary">
          {t("services.environment.restartNote")}
        </p>
        {api.file && (
          <nav
            aria-label={t("services.environment.title")}
            className="flex flex-wrap gap-2"
          >
            {(["variables", "file"] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-current={tab === key ? "page" : undefined}
                disabled={draft.busy || fileBusy}
                onClick={() => {
                  if (tab !== key)
                    guard.requestAction(() => {
                      draft.discard();
                      setTab(key);
                    });
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-40 ${tab === key ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-white/5"}`}
              >
                {key === "file" ? (
                  <FileCode2 size={17} />
                ) : (
                  <Variable size={17} />
                )}
                {t(`services.environment.tabs.${key}`)}
              </button>
            ))}
          </nav>
        )}
      </header>
      {draft.error && (
        <p role="alert" className="px-5 py-3 text-sm text-rose-300">
          {draft.error}
        </p>
      )}
      {draft.saved && (
        <p role="status" className="px-5 py-3 text-sm text-emerald-300">
          {t("adminServices.environmentSaved")}
        </p>
      )}
      {draft.loading && (
        <p role="status" className="p-5 text-sm text-text-secondary">
          {t("common.loading")}
        </p>
      )}
      {locked && (
        <p role="status" className="px-5 py-3 text-sm text-amber-300">
          {t("services.installation.environment.locked")}
        </p>
      )}
      {tab === "variables" ? (
        <EnvironmentVariablesPanel draft={draft} locked={locked} />
      ) : (
        api.file && (
          <div className="p-4">
            <EnvironmentFilePanel
              serviceId={serviceId}
              api={api.file}
              readable={!!draft.metadata?.sourceFileReadable}
              disabled={locked}
              onEditingChange={setFileBlocked}
              onBusyChange={setFileBusy}
              onBack={() => setTab("variables")}
              onSaved={async () => {
                await draft.refresh();
                await onSaved?.();
              }}
            />
          </div>
        )
      )}
    </section>
  );
};
