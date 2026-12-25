import { api } from "@/shared/api/client";
import { useConfirmation } from "@/shared/ui/dialog/useConfirmation";
import {
  SERVICE_PERMISSION_PRESETS,
  withServicePermissionDependencies,
  type ServiceAccessSummary,
  type ServiceInvitationSummary,
  type ServiceMemberSummary,
  type ServicePermission,
} from "@shared/types";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ServiceMembersReadOnly } from "./components/ServiceMembersReadOnly";
import { ServicePermissionSelector } from "./components/ServicePermissionSelector";

const button =
  "rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40";
export function ServiceMembers({ serviceId }: { serviceId: string }) {
  const { confirm, confirmationDialog } = useConfirmation();

  const { t } = useTranslation();
  const [members, setMembers] = useState<ServiceMemberSummary[]>([]);
  const [invitations, setInvitations] = useState<ServiceInvitationSummary[]>(
    [],
  );
  const [access, setAccess] = useState<ServiceAccessSummary>();
  const [username, setUsername] = useState("");
  const [permissions, setPermissions] = useState<ServicePermission[]>([
    "service:view",
  ]);
  const [editing, setEditing] = useState<number>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const detail = await api.get<{ access: ServiceAccessSummary }>(
        `/services/${serviceId}`,
      );
      setAccess(detail.data.access);
      if (!detail.data.access.permissions.includes("service:members:view"))
        return;
      const rows = await api.get<ServiceMemberSummary[]>(
        `/services/${serviceId}/members`,
      );
      setMembers(rows.data);
      if (!detail.data.access.permissions.includes("service:members:manage"))
        return;
      try {
        setInvitations(
          (
            await api.get<ServiceInvitationSummary[]>(
              `/services/${serviceId}/invitations`,
            )
          ).data,
        );
      } catch {
        setError(t("serviceMembers.migrationRequired"));
      }
    } catch {
      setError(t("serviceMembers.failed"));
    }
  }, [serviceId, t]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- State is committed after awaited network I/O.
    void load();
  }, [load]);
  const action = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
    } catch {
      setError(t("serviceMembers.failed"));
    } finally {
      setBusy(false);
    }
  };
  const canManage = access?.permissions.includes("service:members:manage");
  return (
    <>
      {" "}
      {confirmationDialog}
      <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5">
        <header>
          <h2 className="text-xl font-semibold">{t("serviceMembers.title")}</h2>
          <p className="mt-2 text-sm text-text-secondary">
            {t("serviceMembers.help")}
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
        {!canManage || !access ? (
          <ServiceMembersReadOnly members={members} />
        ) : (
          <>
            <div className="space-y-3 rounded-xl border border-border-subtle p-4">
              <h3 className="font-medium">
                {t(editing ? "serviceMembers.edit" : "serviceMembers.invite")}
              </h3>
              {!editing && (
                <label className="block text-sm">
                  {t("serviceMembers.username")}
                  <input
                    value={username}
                    maxLength={100}
                    onChange={(event) => setUsername(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-border-subtle bg-background p-2"
                  />
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                {Object.entries(SERVICE_PERMISSION_PRESETS).map(
                  ([key, preset]) => (
                    <button
                      key={key}
                      type="button"
                      className={button}
                      onClick={() =>
                        setPermissions(
                          preset.filter((value) =>
                            access.permissions.includes(value),
                          ) as ServicePermission[],
                        )
                      }
                    >
                      {t(`serviceMembers.presets.${key}`)}
                    </button>
                  ),
                )}
              </div>
              <ServicePermissionSelector
                allowed={access.permissions}
                selected={permissions}
                onChange={setPermissions}
              />
              <p className="text-xs text-text-secondary">
                {t("serviceMembers.secretWarning")}
              </p>
              <div className="flex gap-2">
                <button
                  className={`${button} bg-primary text-white`}
                  disabled={busy || (!editing && !username.trim())}
                  onClick={() =>
                    void action(async () => {
                      if (editing)
                        await api.patch(
                          `/services/${serviceId}/members/${editing}`,
                          { permissions },
                        );
                      else
                        await api.post(`/services/${serviceId}/invitations`, {
                          username: username.trim(),
                          permissions,
                        });
                      setUsername("");
                      setEditing(undefined);
                      setPermissions(["service:view"]);
                    })
                  }
                >
                  {t(
                    editing
                      ? "serviceMembers.save"
                      : "serviceMembers.sendInvitation",
                  )}
                </button>
                {editing && (
                  <button
                    className={button}
                    onClick={() => {
                      setEditing(undefined);
                      setPermissions(["service:view"]);
                    }}
                  >
                    {t("serviceMembers.cancel")}
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-3">
              {members.map((member) => (
                <article
                  key={member.userId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle p-4"
                >
                  <div>
                    <strong>{member.user?.username ?? member.userId}</strong>
                    <p className="mt-1 text-xs text-text-secondary">
                      {t("serviceMembers.grantCount", {
                        count: member.permissions.length,
                      })}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      className={button}
                      disabled={busy || member.userId === access.ownerId}
                      onClick={() => {
                        setEditing(member.userId);
                        setPermissions(
                          withServicePermissionDependencies(member.permissions),
                        );
                      }}
                    >
                      {t("serviceMembers.edit")}
                    </button>
                    <button
                      className={`${button} text-red-300`}
                      disabled={busy}
                      onClick={async () => {
                        if (await confirm(t("serviceMembers.removeConfirm")))
                          void action(() =>
                            api.delete(
                              `/services/${serviceId}/members/${member.userId}`,
                            ),
                          );
                      }}
                    >
                      {t("serviceMembers.remove")}
                    </button>
                  </div>
                </article>
              ))}
              {!members.length && (
                <p className="text-sm text-text-secondary">
                  {t("serviceMembers.empty")}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <h3 className="font-medium">{t("serviceMembers.pending")}</h3>
              {invitations.map((invite) => (
                <article
                  key={invite.id}
                  className="flex items-center justify-between rounded-xl border border-border-subtle p-3"
                >
                  <div>
                    {invite.username}
                    <p className="text-xs text-text-secondary">
                      {t("serviceMembers.expires", {
                        date: new Date(invite.expiresAt).toLocaleString(),
                      })}
                    </p>
                  </div>
                  <button
                    className={button}
                    disabled={busy}
                    onClick={() =>
                      void action(() =>
                        api.delete(
                          `/services/${serviceId}/invitations/${invite.id}`,
                        ),
                      )
                    }
                  >
                    {t("serviceMembers.revoke")}
                  </button>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}
