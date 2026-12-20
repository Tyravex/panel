import { useMinecraftProxyConfiguration } from "./useMinecraftProxyConfiguration";
import { useTranslation } from "react-i18next";
import { Network, Plus, Trash2 } from "lucide-react";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";

export function MinecraftProxyConfigurationForm({
  serviceId,
  admin = false,
  disabled = false,
  onSaved,
}: {
  serviceId: string;
  admin?: boolean;
  disabled?: boolean;
  onSaved?: () => unknown;
}) {
  const { t } = useTranslation();
  const { query, form, setForm, saving, error, saved, save } =
    useMinecraftProxyConfiguration({ serviceId, admin, onSaved });
  if (query.isError)
    return (
      <p role="alert" className="text-red-400">
        {t("services.proxy.loadError")}
      </p>
    );
  if (!query.data || !form) return <p role="status">{t("common.loading")}</p>;
  const view = query.data;
  return (
    <form
      onSubmit={save}
      className="space-y-4 rounded-xl border border-border bg-background-secondary p-4"
    >
      <div className="flex items-center gap-2">
        <Network className="h-5 w-5 text-primary" />
        <h2 className="font-semibold">
          {t("services.proxy.title")} ·{" "}
          {view.engine === "velocity" ? "Velocity" : "BungeeCord"}
        </h2>
        <InfoTip label={t("services.proxy.title")}>
          {t("services.proxy.help")}
        </InfoTip>
      </div>
      <p className="text-xs text-text-secondary">
        {t("services.proxy.assignedPort", { port: view.allocatedPort ?? "—" })}
      </p>
      <p className="rounded-lg border border-amber-400/25 bg-amber-400/5 p-3 text-xs text-amber-300">
        {t(
          view.engine === "velocity"
            ? "services.proxy.velocitySecurity"
            : "services.proxy.bungeeSecurity",
        )}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm text-emerald-400">
          {t("services.proxy.saved")}
        </p>
      )}
      <fieldset
        disabled={disabled || saving || !view.editable}
        className="space-y-4 disabled:opacity-70"
      >
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span>{t("services.proxy.version")}</span>
            <select
              disabled={view.installed}
              value={form.version}
              onChange={(e) => setForm({ ...form, version: e.target.value })}
              className="w-full rounded-lg border border-border bg-background p-2"
            >
              {view.versions.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>{t("services.proxy.maxPlayers")}</span>
            <input
              type="number"
              min={1}
              max={10000}
              required
              value={form.maxPlayers}
              onChange={(e) =>
                setForm({ ...form, maxPlayers: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-border bg-background p-2"
            />
          </label>
        </div>
        <label className="block space-y-1 text-sm">
          <span>MOTD</span>
          <input
            maxLength={300}
            value={form.motd}
            onChange={(e) => setForm({ ...form, motd: e.target.value })}
            className="w-full rounded-lg border border-border bg-background p-2"
          />
        </label>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium">
            {t("services.proxy.backends")}
          </h3>
          <button
            type="button"
            disabled={form.backends.length >= 32}
            onClick={() =>
              setForm({
                ...form,
                backends: [
                  ...form.backends,
                  { name: `server${form.backends.length + 1}`, serviceId: "" },
                ],
              })
            }
            className="flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs"
          >
            <Plus size={14} />
            {t("services.proxy.addBackend")}
          </button>
        </div>
        {!form.backends.length && (
          <p className="text-xs text-text-secondary">
            {t("services.proxy.empty")}
          </p>
        )}
        {form.backends.map((row, index) => (
          <div
            key={index}
            className="grid items-end gap-2 rounded-lg border border-border p-3 md:grid-cols-[1fr_2fr_auto]"
          >
            <label className="text-xs">
              {t("services.proxy.backendName")}
              <input
                required
                pattern="[a-z][a-z0-9_-]{0,31}"
                value={row.name}
                onChange={(e) => {
                  const previous = row.name;
                  setForm({
                    ...form,
                    backends: form.backends.map((r, i) =>
                      i === index ? { ...r, name: e.target.value } : r,
                    ),
                    fallback: form.fallback.map((n) =>
                      n === previous ? e.target.value : n,
                    ),
                  });
                }}
                className="mt-1 w-full rounded border border-border bg-background p-2"
              />
            </label>
            <label className="text-xs">
              {t("services.proxy.service")}
              <select
                required
                value={row.serviceId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    backends: form.backends.map((r, i) =>
                      i === index ? { ...r, serviceId: e.target.value } : r,
                    ),
                    fallback: form.fallback.length ? form.fallback : [row.name],
                  })
                }
                className="mt-1 w-full rounded border border-border bg-background p-2"
              >
                <option value="">{t("services.proxy.selectService")}</option>
                {view.candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.nodeName ? ` · ${c.nodeName}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              aria-label={t("services.proxy.remove")}
              onClick={() =>
                setForm({
                  ...form,
                  backends: form.backends.filter((_, i) => i !== index),
                  fallback: form.fallback.filter((n) => n !== row.name),
                })
              }
              className="rounded border border-border p-2 text-red-400"
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {!!form.backends.length && (
          <label className="block text-sm">
            {t("services.proxy.defaultServer")}
            <select
              required
              value={form.fallback[0] ?? ""}
              onChange={(e) => setForm({ ...form, fallback: [e.target.value] })}
              className="mt-1 w-full rounded-lg border border-border bg-background p-2"
            >
              <option value="">{t("services.proxy.selectService")}</option>
              {form.backends
                .filter((row) => row.serviceId)
                .map((row) => (
                  <option key={row.name}>{row.name}</option>
                ))}
            </select>
          </label>
        )}
        <p className="text-xs text-text-secondary">
          {t("services.proxy.restartNote")}
        </p>
        <button
          disabled={saving || !form.version}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
        >
          {t(saving ? "common.loading" : "common.save")}
        </button>
      </fieldset>
    </form>
  );
}
