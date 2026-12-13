import { api } from "@/shared/api/client";
import { PrivateField, PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { useConfirmation } from "@/shared/ui/dialog/useConfirmation";
import type {
  ServiceDatabaseEngine,
  ServiceDatabaseHostSummary,
} from "@shared/types";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
const button =
  "rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40";
const defaults = {
  name: "",
  engine: "postgresql" as ServiceDatabaseEngine,
  hostname: "",
  port: 5432,
  tls: true,
  enabled: false,
  maxDatabases: 100,
  username: "",
  password: "",
  authDatabase: "",
  serverPublicKey: "",
};
export function AdminDatabaseHosts() {
  const { confirm, confirmationDialog } = useConfirmation();

  const { t } = useTranslation();
  const [hosts, setHosts] = useState<ServiceDatabaseHostSummary[]>([]);
  const [ready, setReady] = useState(false);
  const [form, setForm] = useState({ ...defaults });
  const [editing, setEditing] = useState<string>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    try {
      const result = await api.get<{
        state: string;
        hosts: ServiceDatabaseHostSummary[];
      }>("/admin/database-hosts");
      setHosts(result.data.hosts);
      setReady(result.data.state === "ready");
    } catch {
      setError(t("serviceDatabases.failed"));
    }
  }, [t]);
  useEffect(() => {
    void load();
  }, [load]);
  const action = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      await load();
    } catch {
      setError(t("serviceDatabases.failed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {" "}
      {confirmationDialog}
      <section className="space-y-5">
        <header>
          <h1 className="text-2xl font-semibold">
            {t("serviceDatabases.hostsTitle")}
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            {t("serviceDatabases.hostsHelp")}
          </p>
        </header>
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-500/30 p-3 text-red-300"
          >
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-emerald-400">
            {notice}
          </p>
        )}
        {!ready ? (
          <p>{t("serviceDatabases.migrationRequired")}</p>
        ) : (
          <>
            <form
              className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5"
              onSubmit={(event) => {
                event.preventDefault();
                void action(async () => {
                  const data = {
                    ...form,
                    password: form.password || undefined,
                    authDatabase: form.authDatabase || undefined,
                  };
                  if (editing)
                    await api.patch(`/admin/database-hosts/${editing}`, data);
                  else await api.post("/admin/database-hosts", data);
                  setEditing(undefined);
                  setForm({ ...defaults });
                });
              }}
            >
              <h2 className="text-lg font-semibold">
                {t(
                  editing
                    ? "serviceDatabases.editHost"
                    : "serviceDatabases.addHost",
                )}
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                <label>
                  {t("serviceDatabases.name")}
                  <input
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={(event) =>
                      setForm({ ...form, name: event.target.value })
                    }
                    className="mt-1 block w-full rounded-lg border border-border-subtle bg-background p-2"
                  />
                </label>
                <label>
                  {t("serviceDatabases.engine")}
                  <select
                    value={form.engine}
                    onChange={(event) => {
                      const engine = event.target
                        .value as ServiceDatabaseEngine;
                      setForm({
                        ...form,
                        engine,
                        port:
                          engine === "postgresql"
                            ? 5432
                            : engine === "mongodb"
                              ? 27017
                              : 3306,
                      });
                    }}
                    className="mt-1 block w-full rounded-lg border border-border-subtle bg-background p-2"
                  >
                    {(
                      ["postgresql", "mysql", "mariadb", "mongodb"] as const
                    ).map((engine) => (
                      <option key={engine}>{engine}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("serviceDatabases.hostname")}
                  <input
                    required
                    maxLength={253}
                    value={form.hostname}
                    onChange={(event) =>
                      setForm({ ...form, hostname: event.target.value })
                    }
                    className="mt-1 block w-full rounded-lg border border-border-subtle bg-background p-2"
                  />
                </label>
                <label>
                  {t("serviceDatabases.port")}
                  <input
                    type="number"
                    min="1"
                    max="65535"
                    required
                    value={form.port}
                    onChange={(event) =>
                      setForm({ ...form, port: Number(event.target.value) })
                    }
                    className="mt-1 block w-full rounded-lg border border-border-subtle bg-background p-2"
                  />
                </label>
                <label>
                  {t("serviceDatabases.adminUsername")}
                  <input
                    required
                    maxLength={128}
                    autoComplete="off"
                    value={form.username}
                    onChange={(event) =>
                      setForm({ ...form, username: event.target.value })
                    }
                    className="mt-1 block w-full rounded-lg border border-border-subtle bg-background p-2"
                  />
                </label>
                <label>
                  {t("serviceDatabases.adminPassword")}
                  <PrivateField kind="secret">
                    <input
                      type="password"
                      required={!editing}
                      maxLength={1024}
                      autoComplete="new-password"
                      value={form.password}
                      onChange={(event) =>
                        setForm({ ...form, password: event.target.value })
                      }
                      placeholder={
                        editing ? t("serviceDatabases.keepPassword") : ""
                      }
                      className="mt-1 block w-full rounded-lg border border-border-subtle bg-background p-2"
                    />
                  </PrivateField>
                </label>
                <label>
                  {t("serviceDatabases.authDatabase")}
                  <input
                    maxLength={64}
                    value={form.authDatabase}
                    onChange={(event) =>
                      setForm({ ...form, authDatabase: event.target.value })
                    }
                    className="mt-1 block w-full rounded-lg border border-border-subtle bg-background p-2"
                  />
                </label>
                <label>
                  {t("serviceDatabases.hostLimit")}
                  <input
                    type="number"
                    min="1"
                    max="100000"
                    required
                    value={form.maxDatabases}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        maxDatabases: Number(event.target.value),
                      })
                    }
                    className="mt-1 block w-full rounded-lg border border-border-subtle bg-background p-2"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.tls}
                    onChange={(event) =>
                      setForm({ ...form, tls: event.target.checked })
                    }
                  />
                  {t("serviceDatabases.tls")}
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.enabled}
                    onChange={(event) =>
                      setForm({ ...form, enabled: event.target.checked })
                    }
                  />
                  {t("serviceDatabases.enabled")}
                </label>
              </div>
              {form.engine === "mysql" && !form.tls && (
                <label className="block text-sm">
                  {t("serviceDatabases.serverPublicKey")}
                  <textarea
                    value={form.serverPublicKey}
                    onChange={(event) =>
                      setForm({ ...form, serverPublicKey: event.target.value })
                    }
                    maxLength={8192}
                    className="mt-1 block w-full rounded-lg border border-border-subtle bg-background p-2 font-mono text-xs"
                  />
                  <span className="text-xs text-text-secondary">
                    {t("serviceDatabases.serverPublicKeyHelp")}
                  </span>
                </label>
              )}
              <p className="text-xs text-text-secondary">
                {t("serviceDatabases.hostCredentialsHelp")}
              </p>
              <button
                className={`${button} bg-primary text-white`}
                disabled={busy}
              >
                {t("serviceDatabases.saveHost")}
              </button>
              {editing && (
                <button
                  type="button"
                  className={`${button} ml-2`}
                  onClick={() => {
                    setEditing(undefined);
                    setForm({ ...defaults });
                  }}
                >
                  {t("serviceMembers.cancel")}
                </button>
              )}
            </form>
            <div className="grid gap-4 lg:grid-cols-2">
              {hosts.map((host) => (
                <article
                  key={host.id}
                  className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4"
                >
                  <header className="flex justify-between gap-2">
                    <h2 className="font-semibold">{host.name}</h2>
                    <span
                      className={
                        host.enabled ? "text-emerald-400" : "text-red-300"
                      }
                    >
                      {t(
                        host.enabled
                          ? "serviceDatabases.enabled"
                          : "serviceDatabases.disabled",
                      )}
                    </span>
                  </header>
                  <p className="text-sm text-text-secondary">
                    {host.engine} ·{" "}
                    <PrivateValue value={`${host.hostname}:${host.port}`} />
                  </p>
                  <p className="text-sm">
                    {host.databaseCount} / {host.maxDatabases}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={button}
                      disabled={busy}
                      onClick={() => {
                        setEditing(host.id);
                        setForm({
                          ...defaults,
                          name: host.name,
                          engine: host.engine,
                          hostname: host.hostname,
                          port: host.port,
                          tls: host.tls,
                          enabled: host.enabled,
                          maxDatabases: host.maxDatabases,
                        });
                      }}
                    >
                      {t("serviceDatabases.editHost")}
                    </button>
                    <button
                      className={button}
                      disabled={busy}
                      onClick={() =>
                        void action(async () => {
                          await api.post(
                            `/admin/database-hosts/${host.id}/test`,
                          );
                          setNotice(t("serviceDatabases.testPassed"));
                        })
                      }
                    >
                      {t("serviceDatabases.test")}
                    </button>
                    <button
                      className={`${button} text-red-300`}
                      disabled={busy || host.databaseCount > 0}
                      onClick={async () => {
                        if (
                          await confirm(t("serviceDatabases.deleteHostConfirm"))
                        )
                          void action(() =>
                            api.delete(`/admin/database-hosts/${host.id}`),
                          );
                      }}
                    >
                      {t("serviceDatabases.delete")}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}
