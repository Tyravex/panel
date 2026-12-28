import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useCallback, useEffect, useState } from "react";
import { PluginRoleHintSlot } from "@/features/plugins/sdk/slots";
import { refreshCurrentUser } from "@/features/auth/model/refreshCurrentUser";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { toast } from "@/shared/ui/toast";
import { api } from "@/shared/api/client";
import { SurfaceCard } from "@/shared/ui/surface/SurfaceCard";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";

type Permission = {
  id: string;
  name: string;
};

type Role = {
  id: string;
  name: string;
  permissions: Permission[];
  _count: {
    users: number;
  };
};

type Assignment = {
  assignedAt: string;
  role: {
    id: string;
    name: string;
    permissions: Permission[];
  };
};

type Props = {
  user: {
    id: number;
    username: string;
    email: string;
  };
  onChanged: () => void;
};

function getErrorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (
      error as {
        response?: {
          data?: {
            message?: string | string[];
          };
        };
      }
    ).response;

    const message = response?.data?.message;

    if (typeof message === "string") {
      return message;
    }

    if (Array.isArray(message)) {
      return message.join(", ");
    }
  }

  return error instanceof Error ? error.message : "Request failed";
}

export const RoleManagementPanel = ({ user, onChanged }: Props) => {
  const { t } = useTranslation();
  const currentUser = useAuthStore((state) => state.user);
  const canAssignRoles = !!currentUser?.permissions?.includes("role:assign");

  const [roles, setRoles] = useState<Role[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  const [busyRole, setBusyRole] = useState<string | null>(null);

  // Keep a removal pending until the administrator confirms it.
  const [pendingRoleRemoval, setPendingRoleRemoval] = useState<Role | null>(
    null,
  );

  const [loading, setLoading] = useScopedState([user.id], true);
  const [error, setError] = useScopedState([user.id], "");

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const [rolesResponse, assignmentsResponse] = await Promise.all([
        api.get<Role[]>("/admin/rbac/roles", { signal }),
        api.get<Assignment[]>(`/admin/rbac/users/${user.id}/roles`, { signal }),
      ]);

      if (!signal?.aborted) {
        setRoles(rolesResponse.data);
        setAssignments(assignmentsResponse.data);
      }
    },
    [user.id],
  );

  useEffect(() => {
    const controller = new AbortController();

    // eslint-disable-next-line react-hooks/set-state-in-effect -- State is committed after awaited network I/O.
    load(controller.signal)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(getErrorMessage(reason));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [load, setError, setLoading]);

  const changeRole = async (role: Role, assigned: boolean) => {
    if (!canAssignRoles || busyRole) return;

    setBusyRole(role.id);
    setError("");
    const notice = toast.loading(t("common.saving"), {
      id: `admin-user-role:${user.id}:${role.id}`,
    });

    try {
      const path =
        `/admin/rbac/users/${user.id}/roles/` + encodeURIComponent(role.id);

      if (assigned) {
        await api.delete(path);
      } else {
        await api.post(path);
      }

      // Reload memberships after a successful mutation.
      await load();
      if (currentUser?.id === user.id) await refreshCurrentUser();

      // Close the confirmation only after the operation succeeds.
      if (assigned) {
        setPendingRoleRemoval(null);
      }

      onChanged();

      toast.success(
        t(assigned ? "adminUsers.roleRemoved" : "adminUsers.roleAssigned"),
        { id: notice },
      );
    } catch (reason: unknown) {
      const message = getErrorMessage(reason);
      setError(message);
      toast.error(message, { id: notice });
    } finally {
      setBusyRole(null);
    }
  };

  const requestRoleRemoval = (role: Role) => {
    if (!canAssignRoles || busyRole) return;

    setError("");
    setPendingRoleRemoval(role);
  };

  const cancelRoleRemoval = () => {
    if (!busyRole) {
      setPendingRoleRemoval(null);
    }
  };

  const assignedIds = new Set(assignments.map((entry) => entry.role.id));

  return (
    <SurfaceCard>
      {loading && (
        <p role="status" className="text-text-secondary">
          {t("adminUsers.loadingRoles")}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}

      {!loading && (
        <div className="space-y-3">
          {roles.length === 0 && (
            <p className="text-sm text-text-secondary">
              {t("adminUsers.noRoles")}
            </p>
          )}

          {roles.map((role) => {
            const assigned = assignedIds.has(role.id);
            const busy = busyRole !== null;

            return (
              <div
                key={role.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-subtle bg-white/[0.02] p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{role.name}</strong>

                    {assigned && (
                      <span className="rounded-full border border-violet-400/30 bg-violet-400/10 px-2 py-0.5 text-xs text-violet-200">
                        {t("adminUsers.assigned")}
                      </span>
                    )}

                    <span className="text-xs text-text-secondary">
                      {t("adminUsers.roleUsersCount", {
                        count: role._count.users,
                      })}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {role.permissions.length === 0 ? (
                      <span className="text-xs text-text-secondary">
                        {t("adminUsers.noPermissions")}
                      </span>
                    ) : (
                      role.permissions.map((permission) => (
                        <span
                          key={permission.id}
                          className="rounded-md border border-border-subtle px-2 py-1 font-mono text-xs text-text-secondary"
                        >
                          {permission.name}
                        </span>
                      ))
                    )}
                  </div>
                  <PluginRoleHintSlot role={role} location="assignment" />
                </div>

                {canAssignRoles && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (assigned) {
                        requestRoleRemoval(role);
                      } else {
                        void changeRole(role, false);
                      }
                    }}
                    className={
                      assigned
                        ? "rounded-xl border border-red-500/30 px-4 py-2 text-sm text-red-300 transition hover:bg-red-500/10 disabled:opacity-40"
                        : "rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
                    }
                  >
                    {busyRole === role.id
                      ? t("adminUsers.saving")
                      : assigned
                        ? t("adminUsers.removeRole")
                        : t("adminUsers.assignRole")}
                  </button>
                )}
              </div>
            );
          })}

          <p className="text-xs text-text-secondary">
            {t("adminUsers.rolesSecurityHint")}
          </p>
        </div>
      )}

      <ConfirmDialog
        open={canAssignRoles && pendingRoleRemoval !== null}
        destructive
        busy={busyRole !== null}
        title={t("adminUsers.removeRoleTitle")}
        description={t("adminUsers.confirmRemoveRole", {
          role: pendingRoleRemoval?.name ?? "",
          username: user.username,
        })}
        confirmLabel={t("adminUsers.removeRole")}
        onCancel={cancelRoleRemoval}
        onConfirm={() => {
          if (canAssignRoles && pendingRoleRemoval) {
            void changeRole(pendingRoleRemoval, true);
          }
        }}
      />
    </SurfaceCard>
  );
};
