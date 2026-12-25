import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useEffect, useEffectEvent, useState } from "react";
import { FilePlus2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ServiceFileEditor } from "@/features/service-files/components/ServiceFileEditor";
import { environmentError } from "../lib/environmentError";
import type { EnvironmentFileApi, EnvironmentFileSnapshot } from "../types";

export function EnvironmentFilePanel({
  serviceId,
  api,
  readable,
  disabled,
  onEditingChange,
  onBusyChange,
  onSaved,
  onBack,
}: {
  serviceId: string;
  api: EnvironmentFileApi;
  readable: boolean;
  disabled: boolean;
  onEditingChange: (blocked: boolean) => void;
  onBusyChange: (busy: boolean) => void;
  onSaved: () => Promise<void>;
  onBack?: () => void;
}) {
  const { t } = useTranslation();

  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useScopedState(
    [api, serviceId, readable, attempt],
    "",
  );
  const [busy, setBusy] = useState(false);
  const report = useEffectEvent((cause: unknown) =>
    setError(environmentError(cause, t)),
  );
  const reportError = (cause: unknown) => setError(environmentError(cause, t));
  const [file, setFile] = useScopedState<EnvironmentFileSnapshot | null>(
    [api, serviceId, readable, attempt, onEditingChange],
    null,
  );
  useEffect(() => {
    if (!readable) return;
    let active = true;

    onEditingChange(true);
    void api
      .read(serviceId)
      .then((snapshot) => {
        if (active) setFile(snapshot);
      })
      .catch((cause) => {
        if (active) report(cause);
      })
      .finally(() => {
        if (active) onEditingChange(false);
      });
    return () => {
      active = false;
      onEditingChange(false);
    };
  }, [api, serviceId, readable, attempt, onEditingChange, setFile]);
  if (!readable)
    return (
      <p className="rounded-xl border border-border-subtle p-5 text-sm text-text-secondary">
        {t("services.environment.fileAfterInstall")}
      </p>
    );
  return (
    <div className="space-y-4">
      <p className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-text-secondary">
        {t("services.environment.fileHelp")}
      </p>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
      {!file ? (
        error ? (
          <button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
            className="rounded-lg border border-border-subtle px-4 py-2"
          >
            {t("common.refresh")}
          </button>
        ) : (
          <p role="status">{t("common.loading")}</p>
        )
      ) : !file.exists ? (
        <div className="rounded-xl border border-dashed border-border-subtle p-6 text-center">
          <FilePlus2 size={28} className="mx-auto mb-3 text-primary" />
          <p className="mb-4 text-sm text-text-secondary">
            {t("services.environment.fileMissing")}
          </p>
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() => {
              setBusy(true);
              setError("");
              onEditingChange(true);
              onBusyChange(true);
              void api
                .write(serviceId, "", "")
                .then(async (result) => {
                  setFile({
                    text: result.text,
                    hash: result.hash,
                    exists: true,
                  });
                  await onSaved();
                })
                .catch(reportError)
                .finally(() => {
                  setBusy(false);
                  onEditingChange(false);
                  onBusyChange(false);
                });
            }}
            className="rounded-xl bg-primary px-4 py-2 font-semibold text-white disabled:opacity-40"
          >
            {busy ? t("common.loading") : t("services.environment.createFile")}
          </button>
        </div>
      ) : (
        <ServiceFileEditor
          fileName=".env"
          filePath="/.env"
          initialContent={file.text}
          isDemoMode={false}
          writable={!disabled}
          onEditingChange={onEditingChange}
          backLabel={t("services.environment.tabs.variables")}
          onBack={onBack ?? (() => setAttempt((value) => value + 1))}
          onSave={async (text) => {
            setError("");
            onBusyChange(true);
            try {
              const result = await api.write(serviceId, text, file.hash);
              // Keep initialContent stable: the shared editor preserves text typed during a save.
              setFile((current) =>
                current ? { ...current, hash: result.hash } : current,
              );
              void onSaved().catch(reportError);
              return result.text;
            } catch (cause) {
              reportError(cause);
              throw cause;
            } finally {
              onBusyChange(false);
            }
          }}
        />
      )}
    </div>
  );
}
