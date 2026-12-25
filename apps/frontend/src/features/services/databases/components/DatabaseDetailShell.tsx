import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Database, LockKeyhole } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ServiceDatabaseSummary } from "@shared/types";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { databaseField } from "./DatabaseCatalog";
import { DatabaseDataBrowser } from "./DatabaseDataBrowser";
import { DatabaseBackupPanel } from "./DatabaseBackupPanel";

export function DatabaseDetailShell({
  database,
  base,
  permissions,
  admin,
  onTabChange,
  children,
}: {
  database: ServiceDatabaseSummary;
  base: string;
  permissions: string[];
  admin: boolean;
  onTabChange: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState("connection");
  const [userId, setUser] = useState("");
  const can = (key: string) =>
    admin || permissions.includes(`service:databases:${key}`);
  const account = database.users.find(
    (user) => user.id === userId && user.status === "ACTIVE",
  );
  const endpoint = `${base}/${database.id}/workspace`;
  const tabs = ["connection", "users", "data", "backups", "history"];
  const allowed = (key: string) =>
    !["data", "backups", "history"].includes(key) ||
    can(key === "data" ? "data:view" : "backups:view");
  return (
    <div className="space-y-4">
      <Link className="text-xs text-primary" to={base}>
        ← {t("serviceDatabases.title")}
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface p-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Database size={18} />
            {database.name}
          </h2>
          <p className="mt-1 text-xs text-text-secondary">
            {database.engine} · <code>{database.databaseName}</code>
          </p>
        </div>
        <span
          className={
            database.status === "ACTIVE"
              ? "text-xs text-emerald-400"
              : "text-xs text-amber-300"
          }
        >
          {t(`serviceDatabases.status.${database.status}`)}
        </span>
      </header>
      <nav
        className="flex flex-wrap gap-1 border-b border-border-subtle pb-2"
        aria-label={t("serviceDatabases.title")}
      >
        {tabs.map((key) => (
          <button
            key={key}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs disabled:opacity-40 ${tab === key ? "bg-primary/15 text-primary" : "text-text-secondary"}`}
            disabled={!allowed(key)}
            title={
              !allowed(key)
                ? t("serviceDatabases.workspace.permissionRequired")
                : undefined
            }
            onClick={() => {
              onTabChange();
              setTab(key);
            }}
          >
            {!allowed(key) && <LockKeyhole size={12} />}{" "}
            {t(`serviceDatabases.workspace.tabs.${key}`)}
          </button>
        ))}
      </nav>
      <section className="space-y-4 rounded-xl border border-border-subtle bg-surface p-4">
        {tab === "connection" && (
          <>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {[
                ["hostname", database.hostname],
                ["port", String(database.port)],
                ["workspace.databaseName", database.databaseName],
                ["engine", database.engine],
              ].map(([key, value]) => (
                <div key={key}>
                  <dt className="text-xs text-text-secondary">
                    {t(`serviceDatabases.${key}`)}
                  </dt>
                  <dd className="mt-1">
                    <PrivateValue value={value} />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-text-secondary">
              {t("serviceDatabases.workspace.connectionHelp")}
            </p>
          </>
        )}
        {tab === "users" && children}
        {["data", "backups"].includes(tab) && (
          <label className="block space-y-1 text-xs">
            {t("serviceDatabases.workspace.account")}
            <select
              className={`${databaseField} sm:max-w-md`}
              value={userId}
              onChange={(event) => setUser(event.target.value)}
            >
              <option value="">
                {t("serviceDatabases.workspace.chooseAccount")}
              </option>
              {database.users
                .filter((user) => user.status === "ACTIVE")
                .map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.username} ·{" "}
                    {t(`serviceDatabases.grants.${user.grant}`)}
                  </option>
                ))}
            </select>
          </label>
        )}
        {tab === "data" && allowed(tab) && (
          <DatabaseDataBrowser
            key={`${endpoint}:${account?.id ?? "none"}`}
            base={endpoint}
            userId={account?.id ?? ""}
          />
        )}
        {["backups", "history"].includes(tab) && allowed(tab) && (
          <DatabaseBackupPanel
            key={`${endpoint}:${tab}`}
            base={endpoint}
            name={database.databaseName}
            userId={account?.id ?? ""}
            accountAdmin={account?.grant === "admin"}
            can={can}
            admin={admin}
            history={tab === "history"}
          />
        )}
      </section>
    </div>
  );
}
