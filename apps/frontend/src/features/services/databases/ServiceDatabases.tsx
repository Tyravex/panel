import { DatabaseConnectionCode } from "./components/DatabaseConnectionCode";
import { Link } from "react-router-dom";
import { DatabaseCatalog } from "./components/DatabaseCatalog";
import { DatabaseAccounts } from "./components/DatabaseAccounts";
import { DatabaseDetailShell } from "./components/DatabaseDetailShell";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { api } from "@/shared/api/client";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { useConfirmation } from "@/shared/ui/dialog/useConfirmation";
import type {
  ServiceAccessSummary,
  ServiceDatabaseOverview,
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
  selectedId,
}: {
  serviceId: string;
  admin?: boolean;
  selectedId?: string;
}) {
  const actor = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const globalPermissions = useAuthStore((state) => state.user?.permissions);
  const service = useContext(ServiceAccessContext);
  const permissions = service?.access?.permissions;
  const scope = JSON.stringify([
    serviceId,
    selectedId,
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
      selectedId={selectedId}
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
  selectedId,
}: {
  serviceId: string;
  admin: boolean;
  credentialsAllowed: boolean;
  selectedId?: string;
}) {
  const { confirm, confirmationDialog } = useConfirmation();

  const { t } = useTranslation();
  const base = `${admin ? "/admin" : ""}/services/${serviceId}/databases`;
  const [view, setView] = useState<ServiceDatabaseOverview>();
  const [access, setAccess] = useState<ServiceAccessSummary>();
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
          return true;
        })
        .catch((error: unknown) => {
          if (!current()) return false;
          secretGeneration.current++;
          currentAccess.current = undefined;
          setCredential(undefined);
          setAccess(undefined);
          setView(undefined);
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
  const canDelete =
    admin || access?.permissions.includes("service:databases:delete") === true;
  const selected = view?.databases.find(
    (database) => database.id === selectedId,
  );
  return (
    <>
      {confirmationDialog}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}
      {view?.state === "migration-required" && (
        <p>{t("serviceDatabases.migrationRequired")}</p>
      )}
      {!view && !error && (
        <p className="text-sm text-text-secondary">
          {t("serviceDatabases.workspace.loading")}
        </p>
      )}
      {view?.state === "ready" && !selectedId && (
        <DatabaseCatalog
          view={view}
          base={base}
          busy={busy}
          manage={!!manage}
          admin={admin}
          action={action}
        />
      )}
      {view?.state === "ready" && selectedId && !selected && (
        <Link className="text-primary" to={base}>
          {t("serviceDatabases.workspace.notFound")}
        </Link>
      )}
      {selected && view && (
        <DatabaseDetailShell
          key={selected.id}
          database={selected}
          base={base}
          permissions={access?.permissions ?? []}
          admin={admin}
          onTabChange={() => {
            secretGeneration.current++;
            setCredential(undefined);
          }}
        >
          {secrets && credential && (
            <div className="space-y-2 rounded-lg border border-amber-500/30 p-3">
              <strong className="text-xs">
                {t("serviceDatabases.credentials")}
              </strong>
              <p>
                <PrivateValue kind="secret" value={credential.username} />
              </p>
              <p>
                <PrivateValue kind="secret" value={credential.password} />
              </p>
              <DatabaseConnectionCode
                database={selected}
                credential={credential}
              />
              <button
                className={button}
                onClick={() => setCredential(undefined)}
              >
                {t("serviceDatabases.hide")}
              </button>
            </div>
          )}
          <DatabaseAccounts
            database={selected}
            base={base}
            manage={!!manage}
            secrets={!!secrets}
            canDelete={canDelete}
            admin={admin}
            busy={busy}
            userCount={view.databases.reduce(
              (sum, item) => sum + item.users.length,
              0,
            )}
            userLimit={view.policy.userLimit}
            confirm={confirm}
            action={action}
          />
        </DatabaseDetailShell>
      )}
    </>
  );
}
