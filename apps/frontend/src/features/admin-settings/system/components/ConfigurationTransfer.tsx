import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal } from "@/shared/ui/dialog/Modal";
import { upgradeConfiguration, type ConfigurationSection } from "@shared/types";
import { configurationApi } from "../api/configuration.api";
export function ConfigurationTransfer({
  section,
  current,
  canManage,
  onImport,
  fields,
}: {
  section: ConfigurationSection;
  current: Record<string, unknown>;
  canManage: boolean;
  onImport: (value: unknown) => void;
  fields?: readonly string[];
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  const [imported, setImported] = useState<Record<string, unknown> | null>(
      null,
    ),
    [selected, setSelected] = useState<string[]>([]);
  const exportSettings = async () => {
    setBusy(true);
    setError(false);
    try {
      const data = await configurationApi.export(section),
        url = URL.createObjectURL(
          new Blob([JSON.stringify(data, null, 2)], {
            type: "application/json",
          }),
        ),
        link = document.createElement("a");
      link.href = url;
      link.download = `tyravex-${section}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rounded-2xl border border-border-subtle bg-surface p-5">
      <h2 className="font-semibold">
        {t("adminSettings.configuration.transfer")}
      </h2>
      <p className="my-3 text-sm text-text-secondary">
        {t("adminSettings.configuration.transferHelp")}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void exportSettings()}
          className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
        >
          {t("adminSettings.configuration.export")}
        </button>
        {canManage && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
          >
            {t("adminSettings.configuration.import")}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        aria-label={t("adminSettings.configuration.import")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setError(false);
          if (file.size > 262144) {
            setError(true);
            return;
          }
          void file
            .text()
            .then((text) => {
              const data = JSON.parse(text) as {
                format?: unknown;
                sections?: Record<string, unknown>;
              };
              if (
                data.format !== "tyravex.settings.v1" ||
                !data.sections ||
                !Object.prototype.hasOwnProperty.call(data.sections, section)
              )
                throw new Error("Invalid configuration import");
              const value = upgradeConfiguration(
                section,
                data.sections[section],
              ) as unknown as Record<string, unknown>;
              setImported(value);
              setSelected(
                Object.keys(value).filter(
                  (field) =>
                    field !== "mfaRequiredSince" &&
                    (!fields || fields.includes(field)),
                ),
              );
            })
            .catch(() => setError(true));
        }}
      />
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-400">
          {t("adminSettings.configuration.transferError")}
        </p>
      )}
      <Modal
        open={!!imported}
        title={t("adminSettings.configuration.import")}
        description={t("adminSettings.configuration.selectFields")}
        onClose={() => setImported(null)}
      >
        <div className="space-y-3">
          {imported &&
            Object.entries(imported)
              .filter(
                ([field]) =>
                  field !== "mfaRequiredSince" &&
                  (!fields || fields.includes(field)),
              )
              .map(([field, value]) => (
                <label
                  key={field}
                  className="flex items-start gap-3 rounded-xl border border-border-subtle p-3 text-sm"
                >
                  <input
                    type="checkbox"
                    className="mt-1 accent-primary"
                    checked={selected.includes(field)}
                    onChange={(event) =>
                      setSelected((keys) =>
                        event.target.checked
                          ? [...keys, field]
                          : keys.filter((key) => key !== field),
                      )
                    }
                  />
                  <span className="min-w-0">
                    <span className="font-medium">
                      {field === "management"
                        ? t("adminSettings.alertManagement.navigation")
                        : t(`adminSettings.configuration.fields.${field}`)}
                    </span>
                    <span className="mt-1 block break-all text-xs text-text-secondary">
                      {JSON.stringify(current[field])} → {JSON.stringify(value)}
                    </span>
                  </span>
                </label>
              ))}
        </div>
        <button
          type="button"
          disabled={!selected.length}
          className="mt-5 rounded-xl bg-primary px-4 py-2 text-white disabled:opacity-40"
          onClick={() => {
            if (!imported) return;
            onImport({
              ...current,
              ...Object.fromEntries(
                selected.map((key) => [key, imported[key]]),
              ),
            });
            setImported(null);
          }}
        >
          {t("adminSettings.configuration.importDraft")}
        </button>
      </Modal>
    </section>
  );
}
