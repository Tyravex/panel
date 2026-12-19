import { useAuthStore } from "@/app/store/auth.store";
import { api } from "@/shared/api/client";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { useConfirmation } from "@/shared/ui/dialog/useConfirmation";
import type {
  ServiceAccessSummary,
  ServiceDatabaseOverview,
  ServiceDatabasePolicy,
} from "@shared/types";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ServiceAccessContext } from "../access/ServiceAccessContext";
import { serviceDatabaseErrorKey } from "./database-error";
const button =
  "rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40";
export function ServiceDatabases({
  serviceId,
  admin = false,
}: {
  serviceId: string;
  admin?: boolean;
}) {
  const actor = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const globalPermissions = useAuthStore((state) => state.user?.permissions);
  const service = useContext(ServiceAccessContext);
  const permissions = service?.access?.permissions;
  const scope = JSON.stringify([
    serviceId,
    actor,
    sessionVersion,
    admin,
    [...(globalPermissions ?? [])].sort(),
    permissions ? [...permissions].sort() : null,
  ]);
  // A new security context gets fresh state; old requests cannot reach its secret display.
  return actor === undefined ? null : (
    <ScopedServiceDatabases
      key={scope}
      serviceId={serviceId}
      admin={admin}
      credentialsAllowed={
        admin
          ? !!globalPermissions?.includes("service:manage:any")
          : !permissions ||
            permissions.includes("service:databases:credentials")
      }
    />
  );
}

type DatabaseCredential = {
  username: string;
  password: string;
  database: string;
};
function ScopedServiceDatabases({
  serviceId,
  admin,
  credentialsAllowed,
}: {
  serviceId: string;
  admin: boolean;
  credentialsAllowed: boolean;
}) {
  const { confirm, confirmationDialog } = useConfirmation();

  const { t } = useTranslation();
  const base = `${admin ? "/admin" : ""}/services/${serviceId}/databases`;
  const [view, setView] = useState<ServiceDatabaseOverview>();
  const [access, setAccess] = useState<ServiceAccessSummary>();
  const [policy, setPolicy] = useState<ServiceDatabasePolicy>();
  const [name, setName] = useState(""),
    [hostId, setHostId] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [credential, setCredential] = useState<DatabaseCredential>();
  const active = useRef(true);
  const loadGeneration = useRef(0);
  const secretGeneration = useRef(0);
  const actionGeneration = useRef(0);
  const currentAccess = useRef<ServiceAccessSummary | undefined>(undefined);
  const load = useCallback(
    (signal?: AbortSignal) => {
      const request = ++loadGeneration.current;
      const current = () =>
        !signal?.aborted &&
        active.current &&
        request === loadGeneration.current;
      // Subscribe to the access request; state changes belong to its completion,
      // not the effect that starts it. Revalidate before any provider response.
      const accessRequest = admin
        ? Promise.resolve(undefined)
        : api
            .get<{ access: ServiceAccessSummary }>(`/services/${serviceId}`, {
              signal,
            })
            .then((response) => response.data.access);
      return accessRequest
        .then(async (access) => {
          if (!current()) return false;
          if (
            JSON.stringify(currentAccess.current?.permissions) !==
            JSON.stringify(access?.permissions)
          ) {
            secretGeneration.current++;
            setCredential(undefined);
          }
          currentAccess.current = access;
          setAccess(access);
          if (
            !admin &&
            !access?.permissions.includes("service:databases:credentials")
          )
            setCredential(undefined);
          const result = await api.get<ServiceDatabaseOverview>(base, {
            signal,
          });
          if (!current()) return false;
          setView(result.data);
          setPolicy(result.data.policy);
          return true;
        })
        .catch((error: unknown) => {
          if (!current()) return false;
          secretGeneration.current++;
          currentAccess.current = undefined;
          setCredential(undefined);
          setAccess(undefined);
          setView(undefined);
          setPolicy(undefined);
          setError(t(serviceDatabaseErrorKey(error)));
          return false;
        });
    },
    [base, serviceId, admin, t],
  );
  useEffect(() => {
    const controller = new AbortController();
    const loads = loadGeneration;
    const secrets = secretGeneration;
    const actions = actionGeneration;
    active.current = true;
    void load(controller.signal);
    return () => {
      // Navigation cancels transport work as well as preventing stale state commits.
      controller.abort();
      active.current = false;
      loads.current++;
      secrets.current++;
      actions.current++;
    };
  }, [load]);
  useEffect(() => {
    if (!credential) return;
    const timeout = window.setTimeout(() => setCredential(undefined), 30000);
    return () => window.clearTimeout(timeout);
  }, [credential]);
  const action = async (fn: () => Promise<unknown>, reveal = false) => {
    if (busy) return;
    const request = ++actionGeneration.current;
    const secretRequest = secretGeneration.current;
    const current = () =>
      active.current && request === actionGeneration.current;
    setBusy(true);
    setError("");
    setCredential(undefined);
    try {
      const result = await fn();
      if (!current()) return;
      const loaded = await load();
      if (
        current() &&
        loaded &&
        reveal &&
        credentialsAllowed &&
        secretRequest === secretGeneration.current &&
        (admin ||
          currentAccess.current?.permissions.includes(
            "service:databases:credentials",
          ))
      )
        setCredential(result as DatabaseCredential);
    } catch (error) {
      if (current()) setError(t(serviceDatabaseErrorKey(error)));
    } finally {
      if (current()) setBusy(false);
    }
  };
  const manage =
    admin || access?.permissions.includes("service:databases:manage");
  const secrets =
    credentialsAllowed &&
    (admin || access?.permissions.includes("service:databases:credentials"));
  return (
    <>
      {" "}
      {confirmationDialog}
      <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5">
        <header>
          <h2 className="text-xl font-semibold">
            {t("serviceDatabases.title")}
          </h2>
          <p className="mt-2 text-sm text-text-secondary">
            {t("serviceDatabases.help")}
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
        {view?.state === "migration-required" ? (
          <p>{t("serviceDatabases.migrationRequired")}</p>
        ) : (
          view && (
            <>
              <p className="text-sm text-text-secondary">
                {t("serviceDatabases.usage", {
                  databases: view.databases.length,
                  databaseLimit: view.policy.databaseLimit,
                  users: view.databases.reduce(
                    (count, db) => count + db.users.length,
                    0,
                  ),
                  userLimit: view.policy.userLimit,
                })}
              </p>
              {admin && policy && (
                <fieldset className="space-y-3 rounded-xl border border-border-subtle p-4">
                  <legend>{t("serviceDatabases.policy")}</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label>
                      {t("serviceDatabases.databaseLimit")}
                      <input
                        type="number"
                        min="0"
                        max="1000"
                        value={policy.databaseLimit}
                        onChange={(event) =>
                          setPolicy({
                            ...policy,
                            databaseLimit: Number(event.target.value),
                          })
                        }
                        className="block w-full rounded-lg border border-border-subtle bg-background p-2"
                      />
                    </label>
                    <label>
                      {t("serviceDatabases.userLimit")}
                      <input
                        type="number"
                        min="0"
                        max="10000"
                        value={policy.userLimit}
                        onChange={(event) =>
                          setPolicy({
                            ...policy,
                            userLimit: Number(event.target.value),
                          })
                        }
                        className="block w-full rounded-lg border border-border-subtle bg-background p-2"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {(
                      ["postgresql", "mysql", "mariadb", "mongodb"] as const
                    ).map((engine) => (
                      <label key={engine} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={policy.allowedEngines.includes(engine)}
                          onChange={(event) =>
                            setPolicy({
                              ...policy,
                              allowedEngines: event.target.checked
                                ? [...policy.allowedEngines, engine]
                                : policy.allowedEngines.filter(
                                    (value) => value !== engine,
                                  ),
                            })
                          }
                        />
                        {engine}
                      </label>
                    ))}
                  </div>
                  <button
                    className={button}
                    disabled={busy}
                    onClick={() =>
                      void action(() => api.patch(`${base}/policy`, policy))
                    }
                  >
                    {t("serviceDatabases.savePolicy")}
                  </button>
                </fieldset>
              )}
              {manage && (
                <div className="flex flex-wrap gap-2">
                  <input
                    aria-label={t("serviceDatabases.name")}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={100}
                    placeholder={t("serviceDatabases.name")}
                    className="min-w-0 flex-1 rounded-lg border border-border-subtle bg-background p-2"
                  />
                  <select
                    aria-label={t("serviceDatabases.host")}
                    value={hostId}
                    onChange={(event) => setHostId(event.target.value)}
                    className="rounded-lg border border-border-subtle bg-background p-2"
                  >
                    <option value="">{t("serviceDatabases.chooseHost")}</option>
                    {view.hosts.map((host) => (
                      <option key={host.id} value={host.id}>
                        {host.name} · {host.engine}
                      </option>
                    ))}
                  </select>
                  <button
                    className={`${button} bg-primary text-white`}
                    disabled={
                      busy ||
                      !name.trim() ||
                      !hostId ||
                      view.databases.length >= view.policy.databaseLimit
                    }
                    onClick={() =>
                      void action(async () => {
                        await api.post(base, { name: name.trim(), hostId });
                        setName("");
                      })
                    }
                  >
                    {t("serviceDatabases.create")}
                  </button>
                </div>
              )}
              {secrets && credential && (
                <div className="rounded-xl border border-amber-500/30 p-4">
                  <strong>{t("serviceDatabases.credentials")}</strong>
                  <p>
                    <PrivateValue kind="secret" value={credential.username} />
                  </p>
                  <p>
                    <PrivateValue kind="secret" value={credential.password} />
                  </p>
                  <button
                    className={button}
                    onClick={() => setCredential(undefined)}
                  >
                    {t("serviceDatabases.hide")}
                  </button>
                </div>
              )}
              {view.databases.map((database) => (
                <article
                  key={database.id}
                  className="space-y-4 rounded-xl border border-border-subtle p-4"
                >
                  <header className="flex flex-wrap justify-between gap-2">
                    <div>
                      <h3 className="font-semibold">{database.name}</h3>
                      <p className="text-sm text-text-secondary">
                        <PrivateValue
                          value={`${database.hostname}:${database.port}`}
                        />{" "}
                        · {database.engine}
                      </p>
                      <code className="text-xs">{database.databaseName}</code>
                    </div>
                    <span
                      className={
                        database.status === "ACTIVE"
                          ? "text-emerald-400"
                          : "text-amber-300"
                      }
                    >
                      {t(`serviceDatabases.status.${database.status}`)}
                    </span>
                  </header>
                  {database.errorCode && (
                    <p className="text-sm text-red-300">
                      {t("serviceDatabases.providerError")}
                    </p>
                  )}
                  {admin &&
                    (["PROVISIONING", "DELETING"].includes(database.status) ||
                      database.users.some((user) =>
                        ["PROVISIONING", "DELETING"].includes(user.status),
                      )) && (
                      <button
                        className={button}
                        disabled={busy}
                        onClick={async () => {
                          if (
                            await confirm(t("serviceDatabases.recoverConfirm"))
                          )
                            void action(() =>
                              api.post(`${base}/${database.id}/recover`),
                            );
                        }}
                      >
                        {t("serviceDatabases.recover")}
                      </button>
                    )}
                  <div className="space-y-2">
                    {database.users.map((user) => (
                      <div
                        key={user.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background p-3"
                      >
                        <div>
                          <code>{user.username}</code>
                          <p className="text-xs text-text-secondary">
                            {t(`serviceDatabases.grants.${user.grant}`)} ·{" "}
                            {t(`serviceDatabases.status.${user.status}`)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {secrets && user.status === "ACTIVE" && (
                            <button
                              className={button}
                              disabled={busy}
                              onClick={() =>
                                void action(
                                  async () =>
                                    (
                                      await api.post<DatabaseCredential>(
                                        `${base}/${database.id}/users/${user.id}/credentials`,
                                      )
                                    ).data,
                                  true,
                                )
                              }
                            >
                              {t("serviceDatabases.reveal")}
                            </button>
                          )}
                          {manage && (
                            <>
                              <button
                                className={button}
                                disabled={
                                  busy ||
                                  !["ACTIVE", "FAILED"].includes(user.status)
                                }
                                onClick={async () => {
                                  if (
                                    await confirm(
                                      t("serviceDatabases.resetConfirm"),
                                    )
                                  )
                                    void action(() =>
                                      api.post(
                                        `${base}/${database.id}/users/${user.id}/reset-password`,
                                      ),
                                    );
                                }}
                              >
                                {t("serviceDatabases.resetPassword")}
                              </button>
                              <button
                                className={`${button} text-red-300`}
                                disabled={busy}
                                onClick={async () => {
                                  if (
                                    await confirm(
                                      t("serviceDatabases.removeUserConfirm"),
                                    )
                                  )
                                    void action(() =>
                                      api.delete(
                                        `${base}/${database.id}/users/${user.id}`,
                                      ),
                                    );
                                }}
                              >
                                {t("serviceDatabases.removeUser")}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {manage && (
                    <div className="flex flex-wrap justify-between gap-3">
                      <div className="flex gap-2">
                        {(["read", "readwrite", "admin"] as const).map(
                          (grant) => (
                            <button
                              key={grant}
                              className={button}
                              disabled={
                                busy ||
                                database.status !== "ACTIVE" ||
                                view.databases.reduce(
                                  (sum, item) => sum + item.users.length,
                                  0,
                                ) >= view.policy.userLimit
                              }
                              onClick={() =>
                                void action(() =>
                                  api.post(`${base}/${database.id}/users`, {
                                    grant,
                                  }),
                                )
                              }
                            >
                              {t("serviceDatabases.addUser", {
                                grant: t(`serviceDatabases.grants.${grant}`),
                              })}
                            </button>
                          ),
                        )}
                      </div>
                      <button
                        className={`${button} text-red-300`}
                        disabled={
                          busy ||
                          !["ACTIVE", "FAILED"].includes(database.status)
                        }
                        onClick={async () => {
                          if (
                            await confirm(t("serviceDatabases.deleteConfirm"))
                          )
                            void action(() =>
                              api.delete(`${base}/${database.id}`),
                            );
                        }}
                      >
                        {t("serviceDatabases.delete")}
                      </button>
                    </div>
                  )}
                </article>
              ))}
              {!view.databases.length && (
                <p className="text-sm text-text-secondary">
                  {t("serviceDatabases.empty")}
                </p>
              )}
              <p className="text-xs text-text-secondary">
                {t("serviceDatabases.diskNotice")}
              </p>
            </>
          )
        )}
      </section>
    </>
  );
}
