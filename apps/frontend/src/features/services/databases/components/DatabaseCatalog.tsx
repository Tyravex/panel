import { useState } from "react";
import { Link } from "react-router-dom";
import { Database, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import type {
  ServiceDatabaseOverview,
  ServiceDatabasePolicy,
} from "@shared/types";
import { api } from "@/shared/api/client";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export const databaseButton =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-xs font-medium disabled:opacity-40";
export const databaseField =
  "w-full rounded-lg border border-border-subtle bg-background px-3 py-2 text-sm";
export function DatabaseCatalog({
  view,
  base,
  busy,
  manage,
  admin,
  action,
}: {
  view: ServiceDatabaseOverview;
  base: string;
  busy: boolean;
  manage: boolean;
  admin: boolean;
  action: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [hostId, setHost] = useState("");
  const [search, setSearch] = useState("");
  const [engine, setEngine] = useState("");
  const [policyOpen, setPolicyOpen] = useState(false);
  const [policy, setPolicy] = useState<ServiceDatabasePolicy>(view.policy);
  const databases = view.databases.filter(
    (db) =>
      (!engine || db.engine === engine) &&
      `${db.name} ${db.databaseName}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <section className="space-y-4 rounded-xl border border-border-subtle bg-surface p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <Database size={18} />
            {t("serviceDatabases.title")}
          </h2>
          <p className="mt-1 text-xs text-text-secondary">
            {t("serviceDatabases.help")}
          </p>
        </div>
        <span className="text-xs text-text-secondary">
          {t("serviceDatabases.usage", {
            databases: view.databases.length,
            databaseLimit: view.policy.databaseLimit,
            users: view.databases.reduce((sum, db) => sum + db.users.length, 0),
            userLimit: view.policy.userLimit,
          })}
        </span>
      </header>
      <div className="flex flex-wrap gap-2">
        <input
          className={`${databaseField} min-w-40 flex-1`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("serviceDatabases.workspace.search")}
          aria-label={t("serviceDatabases.workspace.search")}
        />
        <select
          className={`${databaseField} sm:w-44`}
          value={engine}
          onChange={(event) => setEngine(event.target.value)}
          aria-label={t("serviceDatabases.engine")}
        >
          <option value="">{t("serviceDatabases.workspace.allEngines")}</option>
          {["postgresql", "mysql", "mariadb", "mongodb"].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        {admin && (
          <button
            className={databaseButton}
            onClick={() => setPolicyOpen(!policyOpen)}
          >
            {t("serviceDatabases.policy")}
          </button>
        )}
      </div>
      {admin && policyOpen && (
        <form
          className="grid gap-3 rounded-lg border border-border-subtle p-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void action(() => api.patch(`${base}/policy`, policy));
          }}
        >
          {(["databaseLimit", "userLimit"] as const).map((key) => (
            <label key={key} className="space-y-1 text-xs">
              {t(`serviceDatabases.${key}`)}
              <input
                className={databaseField}
                type="number"
                min="0"
                max={key === "databaseLimit" ? 1000 : 10000}
                value={policy[key]}
                onChange={(event) =>
                  setPolicy({ ...policy, [key]: Number(event.target.value) })
                }
              />
            </label>
          ))}
          <fieldset className="flex flex-wrap gap-3 sm:col-span-2">
            <legend className="mb-2 text-xs">
              {t("serviceDatabases.engine")}
            </legend>
            {(["postgresql", "mysql", "mariadb", "mongodb"] as const).map(
              (value) => (
                <label key={value} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={policy.allowedEngines.includes(value)}
                    onChange={(event) =>
                      setPolicy({
                        ...policy,
                        allowedEngines: event.target.checked
                          ? [...policy.allowedEngines, value]
                          : policy.allowedEngines.filter(
                              (item) => item !== value,
                            ),
                      })
                    }
                  />
                  {value}
                </label>
              ),
            )}
          </fieldset>
          <button className={databaseButton} disabled={busy}>
            {t("serviceDatabases.savePolicy")}
          </button>
        </form>
      )}
      {manage && (
        <form
          className="flex flex-wrap gap-2 rounded-lg bg-background/50 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void action(async () => {
              await api.post(base, { name: name.trim(), hostId });
              setName("");
            });
          }}
        >
          <input
            className={`${databaseField} min-w-40 flex-1`}
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("serviceDatabases.name")}
            aria-label={t("serviceDatabases.name")}
          />
          <select
            className={`${databaseField} sm:w-64`}
            value={hostId}
            onChange={(event) => setHost(event.target.value)}
            aria-label={t("serviceDatabases.host")}
          >
            <option value="">{t("serviceDatabases.chooseHost")}</option>
            {view.hosts.map((host) => (
              <option key={host.id} value={host.id}>
                {host.name} · {host.engine}
              </option>
            ))}
          </select>
          <button
            className={`${databaseButton} bg-primary text-white`}
            disabled={
              busy ||
              !name.trim() ||
              !hostId ||
              view.databases.length >= view.policy.databaseLimit
            }
          >
            <Plus size={14} />
            {t("serviceDatabases.create")}
          </button>
        </form>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border-subtle text-text-secondary">
            <tr>
              {[
                "name",
                "engine",
                "host",
                "workspace.accounts",
                "workspace.lastBackup",
                "workspace.status",
              ].map((key) => (
                <th key={key} className="px-3 py-2 font-medium">
                  {t(`serviceDatabases.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {databases.map((db) => (
              <tr key={db.id} className="hover:bg-primary/5">
                <td className="px-3 py-3">
                  <Link
                    className="font-medium text-primary"
                    to={`${base}/${db.id}`}
                  >
                    {db.name}
                  </Link>
                  <code className="mt-1 block text-[11px] text-text-secondary">
                    {db.databaseName}
                  </code>
                </td>
                <td className="px-3 py-3">{db.engine}</td>
                <td className="px-3 py-3">
                  <PrivateValue value={`${db.hostname}:${db.port}`} />
                </td>
                <td className="px-3 py-3">{db.users.length}</td>
                <td className="px-3 py-3 text-text-secondary">
                  {db.lastBackupAt
                    ? new Date(db.lastBackupAt).toLocaleString()
                    : "—"}
                </td>
                <td
                  className={`px-3 py-3 ${db.status === "ACTIVE" ? "text-emerald-400" : "text-amber-400"}`}
                >
                  {t(`serviceDatabases.status.${db.status}`)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!databases.length && (
        <p className="py-5 text-center text-sm text-text-secondary">
          {t("serviceDatabases.empty")}
        </p>
      )}
      <p className="text-[11px] text-text-secondary">
        {t("serviceDatabases.diskNotice")}
      </p>
    </section>
  );
}
