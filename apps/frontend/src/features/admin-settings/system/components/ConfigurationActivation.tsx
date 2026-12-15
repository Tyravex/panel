import { useState } from "react";
import { Link } from "react-router-dom";
import { Power } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ConfigurationPreview, ConfigurationRecord } from "@shared/types";
import { Modal } from "@/shared/ui/dialog/Modal";
import { configurationApi } from "../api/configuration.api";
import { configurationActivation } from "../lib/configurationActivation";
import { configurationKey } from "../hooks/useConfiguration";
import { configurationError } from "../lib/configurationError";
import {
  configurationEditPath,
  type SecurityView,
} from "../config/configurationViews";

export function ConfigurationActivation({
  record,
  sessionKey,
  view,
}: {
  record: ConfigurationRecord;
  sessionKey: string;
  view?: SecurityView;
}) {
  const { t } = useTranslation(),
    client = useQueryClient();
  const [pending, setPending] = useState<{
      preview: ConfigurationPreview;
      value: Record<string, unknown>;
      version: number;
    } | null>(null),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const change = configurationActivation(record, view);
  if (
    !change ||
    record.section === "resources" ||
    record.section === "operations"
  )
    return null;
  const action = t(
    change.enabled
      ? "adminSettings.overview.disable"
      : "adminSettings.overview.enable",
  );
  const feature = t(
    `adminSettings.overview.activationLabels.${record.section}`,
  );
  const open = async () => {
    if (!change.value || change.blocked || busy) return;
    setBusy(true);
    setError("");
    try {
      const preview = await configurationApi.preview(
        record.section,
        change.value,
        record.version,
      );
      setPending({ preview, value: change.value, version: record.version });
    } catch {
      setError("previewError");
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!pending || busy || !password) return;
    setBusy(true);
    setError("");
    try {
      const saved = await configurationApi.save(
        record.section,
        pending.value,
        pending.version,
        password,
      );
      client.setQueryData(configurationKey(record.section, sessionKey), saved);
      void client.invalidateQueries({
        queryKey: ["configuration-history", sessionKey, record.section],
      });
      setPending(null);
    } catch (error) {
      setError(configurationError(error, "saveError"));
    } finally {
      setPassword("");
      setBusy(false);
    }
  };
  const style =
    "inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2.5 text-sm font-semibold text-primary disabled:opacity-40";
  return (
    <>
      <div className="space-y-2">
        {change.value ? (
          <button
            type="button"
            disabled={busy || change.blocked}
            aria-label={`${action}: ${feature}`}
            onClick={() => void open()}
            className={style}
          >
            <Power size={16} aria-hidden="true" />
            {action}
          </button>
        ) : (
          <Link
            to={configurationEditPath(record.section, view)}
            aria-label={`${action}: ${feature}`}
            className={style}
          >
            <Power size={16} aria-hidden="true" />
            {action}
          </Link>
        )}
        {change.blocked && (
          <p className="max-w-sm text-xs leading-5 text-text-secondary">
            {t(
              record.section === "security"
                ? "adminSettings.overview.mfaDisableBlocked"
                : "adminSettings.overview.configureFirst",
            )}
          </p>
        )}
        {error && !pending && (
          <p role="alert" className="max-w-sm text-sm text-status-danger">
            {t(`adminSettings.configuration.${error}`)}
          </p>
        )}
      </div>
      <Modal
        open={!!pending}
        title={t("adminSettings.overview.confirmActivation")}
        description={t("adminSettings.configuration.previewHelp")}
        busy={busy}
        onClose={() => {
          setPending(null);
          setPassword("");
          setError("");
        }}
      >
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="rounded-xl border border-border-subtle p-4">
            <p className="font-semibold">{feature}</p>
            <p className="mt-2 text-sm">
              {t(
                change.enabled
                  ? "adminSettings.overview.enabled"
                  : "adminSettings.overview.disabled",
              )}{" "}
              →{" "}
              {t(
                change.enabled
                  ? "adminSettings.overview.disabled"
                  : "adminSettings.overview.enabled",
              )}
            </p>
            <p className="mt-2 text-sm text-text-secondary">
              {t(`adminSettings.overview.activationHelp.${record.section}`)}
            </p>
          </div>
          {record.section === "maintenance" && pending && (
            <p className="text-sm text-text-secondary">
              {t("adminSettings.configuration.impact", pending.preview.impact)}{" "}
              {t("adminSettings.configuration.runningServices")}
            </p>
          )}
          <label className="block space-y-2 text-sm">
            {t("adminSettings.configuration.confirmPassword")}
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={busy}
              className="w-full rounded-xl border border-border-subtle bg-background p-3"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-status-danger">
              {t(`adminSettings.configuration.${error}`)}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || !password || !pending?.preview.changes.length}
            className="rounded-xl bg-primary px-5 py-2.5 font-semibold text-white disabled:opacity-40"
          >
            {t(busy ? "common.saving" : "common.confirm")}
          </button>
        </form>
      </Modal>
    </>
  );
}
