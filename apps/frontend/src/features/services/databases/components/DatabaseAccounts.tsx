import { useTranslation } from "react-i18next";
import type { ServiceDatabaseSummary } from "@shared/types";
import { api } from "@/shared/api/client";
import { databaseButton } from "./DatabaseCatalog";

export function DatabaseAccounts({
  database,
  base,
  manage,
  secrets,
  canDelete,
  admin,
  busy,
  userLimit,
  userCount,
  confirm,
  action,
}: {
  database: ServiceDatabaseSummary;
  base: string;
  manage: boolean;
  secrets: boolean;
  canDelete: boolean;
  admin: boolean;
  busy: boolean;
  userLimit: number;
  userCount: number;
  confirm: (message: string) => Promise<boolean>;
  action: (fn: () => Promise<unknown>, reveal?: boolean) => Promise<void>;
}) {
  const { t } = useTranslation();
  const endpoint = `${base}/${database.id}`;
  return (
    <div className="space-y-3">
      {database.errorCode && (
        <p className="text-xs text-red-300">
          {t("serviceDatabases.providerError")}
        </p>
      )}
      {admin &&
        (["PROVISIONING", "DELETING"].includes(database.status) ||
          database.users.some((user) =>
            ["PROVISIONING", "DELETING"].includes(user.status),
          )) && (
          <button
            className={databaseButton}
            disabled={busy}
            onClick={async () => {
              if (await confirm(t("serviceDatabases.recoverConfirm")))
                void action(() => api.post(`${endpoint}/recover`));
            }}
          >
            {t("serviceDatabases.recover")}
          </button>
        )}
      {database.users.map((user) => (
        <article
          key={user.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-background/40 p-3"
        >
          <div>
            <code className="text-xs">{user.username}</code>
            <p className="mt-1 text-[11px] text-text-secondary">
              {t(`serviceDatabases.grants.${user.grant}`)} ·{" "}
              {t(`serviceDatabases.status.${user.status}`)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {secrets && user.status === "ACTIVE" && (
              <button
                className={databaseButton}
                disabled={busy}
                onClick={() =>
                  void action(
                    async () =>
                      (
                        await api.post(
                          `${endpoint}/users/${user.id}/credentials`,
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
                  className={databaseButton}
                  disabled={busy || !["ACTIVE", "FAILED"].includes(user.status)}
                  onClick={async () => {
                    if (await confirm(t("serviceDatabases.resetConfirm")))
                      void action(() =>
                        api.post(`${endpoint}/users/${user.id}/reset-password`),
                      );
                  }}
                >
                  {t("serviceDatabases.resetPassword")}
                </button>
                <button
                  className={`${databaseButton} text-red-300`}
                  disabled={busy}
                  onClick={async () => {
                    if (await confirm(t("serviceDatabases.removeUserConfirm")))
                      void action(() =>
                        api.delete(`${endpoint}/users/${user.id}`),
                      );
                  }}
                >
                  {t("serviceDatabases.removeUser")}
                </button>
              </>
            )}
          </div>
        </article>
      ))}
      {manage && (
        <div className="flex flex-wrap gap-2">
          {(["read", "readwrite", "admin"] as const).map((grant) => (
            <button
              key={grant}
              className={databaseButton}
              disabled={
                busy || database.status !== "ACTIVE" || userCount >= userLimit
              }
              onClick={() =>
                void action(() => api.post(`${endpoint}/users`, { grant }))
              }
            >
              {t("serviceDatabases.addUser", {
                grant: t(`serviceDatabases.grants.${grant}`),
              })}
            </button>
          ))}
        </div>
      )}
      {canDelete && (
        <div className="border-t border-border-subtle pt-3">
          <button
            className={`${databaseButton} text-red-300`}
            disabled={busy || !["ACTIVE", "FAILED"].includes(database.status)}
            onClick={async () => {
              if (await confirm(t("serviceDatabases.deleteConfirm")))
                void action(() => api.delete(endpoint));
            }}
          >
            {t("serviceDatabases.delete")}
          </button>
        </div>
      )}
    </div>
  );
}
