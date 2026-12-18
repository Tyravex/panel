import {
  createElement,
  useState,
  type FormEvent,
  type ComponentType,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  CONFIGURATION_PERMISSIONS,
  DEFAULT_CONFIGURATION,
  upgradeConfiguration,
  validateConfiguration,
  type ConfigurationRecord,
  type ConfigurationSection,
  type ConfigurationPreview,
  type MaintenanceSettings,
} from "@shared/types";
import { Modal } from "@/shared/ui/dialog/Modal";
import { formStyles } from "@/shared/ui/form/styles";
import { settingsStyles } from "../../components/settingsStyles";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { configurationApi } from "../api/configuration.api";
import { ConfigurationFields } from "./ConfigurationFields";
import { ConfigurationTransfer } from "./ConfigurationTransfer";
import { ConfigurationHistory } from "./ConfigurationHistory";
import { useConfiguration, configurationKey } from "../hooks/useConfiguration";
import { scopeConfigurationDraft } from "../lib/configurationActivation";
import { configurationError } from "../lib/configurationError";
import { configurationChanges } from "../lib/configurationDiff";
import { ConfigurationChanges } from "./ConfigurationChanges";
import { ConfigurationDraftBar } from "./ConfigurationDraftBar";
import { MaintenancePreview } from "./MaintenancePreview";

export type ConfigurationFieldRenderer = ComponentType<{
  value: Record<string, unknown>;
  disabled: boolean;
  onChange: (field: string, value: unknown) => void;
}>;

function ConfigurationForm({
  record,
  sessionKey,
  canManage,
  onSaved,
  fields,
  titleKey,
  renderFields,
  showHistory = true,
}: {
  record: ConfigurationRecord;
  sessionKey: string;
  canManage: boolean;
  onSaved: (value: ConfigurationRecord) => void;
  fields?: readonly string[];
  titleKey?: string;
  renderFields?: ConfigurationFieldRenderer;
  showHistory?: boolean;
}) {
  const { t } = useTranslation();
  const [baseline, setBaseline] = useState(record);
  const [draft, setDraft] = useState(
      record.value as unknown as Record<string, unknown>,
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<ConfigurationPreview | null>(null),
    [password, setPassword] = useState("");
  const original = baseline.value as unknown as Record<string, unknown>;
  const dirty = configurationChanges(original, draft, fields).length > 0;
  const guard = useUnsavedChanges(dirty);
  // Reconnects may refresh the server version while an administrator is editing.
  // Keep that draft and its CAS version until saved/discarded; only pristine forms adopt updates.
  if (!dirty && !busy && !preview && record.version > baseline.version) {
    setBaseline(record);
    setDraft(record.value as unknown as Record<string, unknown>);
    setError("");
    setPassword("");
  }
  const loadDraft = (value: unknown) => {
    try {
      const next = upgradeConfiguration(
        record.section,
        value,
      ) as unknown as Record<string, unknown>;
      setDraft(scopeConfigurationDraft(original, next, fields));
      setError("");
    } catch {
      setError("invalid");
    }
  };
  const showPreview = async (event: FormEvent) => {
    event.preventDefault();
    if (!dirty || busy || !canManage) return;
    setBusy(true);
    setError("");
    try {
      validateConfiguration(record.section, draft);
      setPreview(
        await configurationApi.preview(record.section, draft, baseline.version),
      );
    } catch {
      setError("previewError");
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await configurationApi.save(
        record.section,
        draft,
        baseline.version,
        password,
      );
      guard.markSaved();
      setPassword("");
      setPreview(null);
      setBaseline(result);
      setDraft(result.value as unknown as Record<string, unknown>);
      onSaved(result);
    } catch (error) {
      setError(configurationError(error, "saveError"));
      setPassword("");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <form
        onSubmit={(event) => void showPreview(event)}
        className={`space-y-4 ${settingsStyles.card}`}
      >
        <header>
          <h2 className={settingsStyles.title}>
            {t(
              titleKey ??
                `adminSettings.configuration.sections.${record.section}`,
            )}
          </h2>
          <p className="mt-2 text-sm text-text-secondary">
            {t(`adminSettings.configuration.descriptions.${record.section}`)}
          </p>
          <p className="mt-2 text-xs text-text-secondary">
            {t("adminSettings.configuration.version", {
              version: baseline.version,
            })}
          </p>
          {canManage && (
            <button
              type="button"
              disabled={busy}
              onClick={() => loadDraft(DEFAULT_CONFIGURATION[record.section])}
              className="mt-3 rounded-lg border border-border-subtle px-3 py-2 text-xs text-text-secondary hover:text-text-primary disabled:opacity-40"
            >
              {t("adminSettings.configuration.defaults")}
            </button>
          )}
        </header>
        {!canManage && (
          <p className="rounded-xl bg-primary/10 p-3 text-sm">
            {t("adminSettings.configuration.readOnly")}
          </p>
        )}
        {record.section === "maintenance" && (
          <MaintenancePreview value={draft as unknown as MaintenanceSettings} />
        )}
        {renderFields ? (
          createElement(renderFields, {
            value: draft,
            disabled: !canManage || busy,
            onChange: (field, value) =>
              setDraft((current) => ({ ...current, [field]: value })),
          })
        ) : (
          <ConfigurationFields
            fields={fields}
            value={draft}
            disabled={!canManage || busy}
            onChange={(field, value) =>
              setDraft((current) => ({ ...current, [field]: value }))
            }
          />
        )}
        {error && (
          <p role="alert" className="text-sm text-rose-400">
            {t(`adminSettings.configuration.${error}`)}
          </p>
        )}
        {canManage && dirty && (
          <ConfigurationDraftBar
            busy={busy}
            discard={() => {
              setDraft(original);
              setError("");
              setPreview(null);
              setPassword("");
              guard.markSaved();
            }}
          />
        )}
      </form>
      {showHistory && (
        <ConfigurationHistory
          section={record.section}
          sessionKey={sessionKey}
          canManage={canManage}
          onRestore={loadDraft}
          current={baseline}
          fields={fields}
        />
      )}
      <ConfigurationTransfer
        fields={fields}
        section={record.section}
        current={draft}
        canManage={canManage}
        onImport={loadDraft}
      />
      <Modal
        open={!!preview}
        title={t("adminSettings.configuration.preview")}
        description={t("adminSettings.configuration.previewHelp")}
        busy={busy}
        onClose={() => {
          setPreview(null);
          setPassword("");
        }}
      >
        <div className="space-y-4">
          <ConfigurationChanges changes={preview?.changes ?? []} />
          {record.section === "maintenance" && preview && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
              <p>{t("adminSettings.configuration.impact", preview.impact)}</p>
              <p className="mt-2">
                {t("adminSettings.configuration.runningServices")}
              </p>
            </div>
          )}
          <label className="block space-y-2 text-sm">
            <span>{t("adminSettings.configuration.confirmPassword")}</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={busy}
              className={formStyles.input}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-rose-400">
              {t(`adminSettings.configuration.${error}`)}
            </p>
          )}
          <button
            type="button"
            disabled={busy || !password || !preview?.changes.length}
            onClick={() => void save()}
            className={formStyles.primary}
          >
            {t(busy ? "common.saving" : "common.save")}
          </button>
        </div>
      </Modal>
    </div>
  );
}
export function ConfigurationEditor({
  section,
  permissions,
  sessionKey,
  fields,
  titleKey,
  renderFields,
  showHistory,
}: {
  section: ConfigurationSection;
  permissions: readonly string[];
  sessionKey: string;
  fields?: readonly string[];
  titleKey?: string;
  renderFields?: ConfigurationFieldRenderer;
  showHistory?: boolean;
}) {
  const { t } = useTranslation(),
    client = useQueryClient();
  const key = configurationKey(section, sessionKey);
  const query = useConfiguration(section, sessionKey);
  if (query.isPending) return <p role="status">{t("common.loading")}</p>;
  if (query.isError && !query.data)
    return (
      <p
        role="alert"
        className="rounded-xl border border-rose-500/30 p-5 text-rose-400"
      >
        {t("adminSettings.configuration.error")}{" "}
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="underline"
        >
          {t("common.refresh")}
        </button>
      </p>
    );
  return (
    <ConfigurationForm
      key={`${sessionKey}:${section}:${fields?.join(",") ?? "all"}`}
      fields={fields}
      titleKey={titleKey}
      renderFields={renderFields}
      showHistory={showHistory}
      record={query.data}
      sessionKey={sessionKey}
      canManage={permissions.includes(
        CONFIGURATION_PERMISSIONS[section].manage,
      )}
      onSaved={(value) => {
        client.setQueryData(key, value);
        if (section === "updates")
          void client.invalidateQueries({ queryKey: ["panel-releases"] });
        void client.invalidateQueries({
          queryKey: ["configuration-history", sessionKey, section],
        });
      }}
    />
  );
}
