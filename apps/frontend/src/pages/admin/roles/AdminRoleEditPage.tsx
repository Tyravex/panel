import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useEffect, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft } from "lucide-react";
import { toast } from "@/shared/ui/toast";
import { useAuthStore } from "@/shared/session/model/auth.store";
import {
  adminRolesApi,
  type AdminRole,
  type RolePermission,
  type RoleInput,
} from "@/features/admin-roles/api/adminRolesApi";
import { AdminRoleForm } from "@/features/admin-roles/components/AdminRoleForm";
import { roleErrorMessage } from "@/features/admin-roles/lib/roleErrorMessage";
import { SurfaceCard } from "@/shared/ui/surface/SurfaceCard";
import { RoleChangeSummary } from "@/features/admin-roles/components/RoleChangeSummary";
import {
  getRoleChanges,
  type RoleChanges,
} from "@/features/admin-roles/lib/roleChanges";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { PluginRoleBadgesSlot as PluginRoleBadges } from "@/features/plugins/sdk/slots";

export const AdminRoleEditPage = () => {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const permissions = useAuthStore((state) => state.user?.permissions);
  const canManage =
    !!permissions?.includes("role:read") &&
    !!permissions?.includes("role:manage");
  const [role, setRole] = useScopedState<AdminRole | null>(
    [id, canManage],
    null,
  );
  const [name, setName] = useScopedState([id, canManage], "");
  const [selected, setSelected] = useScopedState<string[]>([id, canManage], []);
  const [catalog, setCatalog] = useScopedState<RolePermission[]>(
    [id, canManage],
    [],
  );
  const [loading, setLoading] = useScopedState(
    [id, canManage],
    canManage && !!id?.trim(),
  );
  const [saving, setSaving] = useScopedState([id, canManage], false);
  const [error, setError] = useScopedState([id, canManage], "");
  const [notFound, setNotFound] = useScopedState([id, canManage], false);
  const [noChanges, setNoChanges] = useScopedState([id, canManage], false);
  const [pending, setPending] = useScopedState<{
    roleId: string;
    input: RoleInput;
    changes: RoleChanges;
    usersCount: number;
  } | null>([id, canManage], null);
  const isOwner = role?.name.toLowerCase() === "owner";
  // Match loaded data to the current URL before allowing a save.
  const canEdit = canManage && !loading && !!role && role.id === id && !isOwner;
  const unsaved = useUnsavedChanges(
    canEdit &&
      !!role &&
      getRoleChanges(role, { name, permissionIds: selected }, catalog).changed,
  );

  useEffect(() => {
    if (!canManage || !id?.trim()) {
      return;
    }
    const controller = new AbortController();
    void Promise.all([
      adminRolesApi.get(id, controller.signal),
      adminRolesApi.permissions(controller.signal),
    ])
      .then(([found, available]) => {
        if (controller.signal.aborted) return;
        setRole(found);
        setName(found.name);
        setSelected(found.permissions.map((permission) => permission.id));
        setCatalog(available);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          if (
            (reason as { response?: { status?: number } })?.response?.status ===
            404
          )
            setNotFound(true);
          else setError(roleErrorMessage(reason));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [
    id,
    canManage,
    setRole,
    setName,
    setSelected,
    setCatalog,
    setNotFound,
    setError,
    setLoading,
  ]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit || !role || !id || saving || pending) return;
    const input = { name: name.trim(), permissionIds: [...selected] };
    const changes = getRoleChanges(role, input, catalog);
    setError("");
    setNoChanges(!changes.changed);
    if (changes.changed)
      setPending({ roleId: id, input, changes, usersCount: role._count.users });
  };

  const confirmSave = async () => {
    if (!canEdit || !id || !pending || pending.roleId !== id || saving) return;
    setSaving(true);
    setError("");
    const notice = toast.loading(t("common.saving"), {
      id: `admin-role-update:${id}`,
    });
    try {
      await adminRolesApi.update(id, pending.input);
      unsaved.markSaved();
      setPending(null);
      toast.success(t("adminRoles.updated"), { id: notice });
      navigate("/admin/roles");
    } catch (reason: unknown) {
      setPending(null);
      const message = roleErrorMessage(reason);
      setError(message);
      toast.error(message, { id: notice });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <Link
          to="/admin/roles"
          className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-primary"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t("adminRoles.backToRoles")}
        </Link>
        <h1 className="text-3xl font-bold">{t("adminRoles.editRole")}</h1>
        {role?.management && <PluginRoleBadges management={role.management} />}
        <p className="text-text-secondary">{t("adminRoles.editDescription")}</p>
      </header>
      {canManage && loading && (
        <p role="status">{t("adminRoles.loadingRole")}</p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300"
        >
          {error}
        </p>
      )}
      {notFound && <p role="alert">{t("adminRoles.roleNotFound")}</p>}
      {noChanges && <p role="status">{t("adminRoles.review.noChanges")}</p>}
      {!loading && isOwner && (
        <p role="alert">{t("adminRoles.ownerProtected")}</p>
      )}
      {canEdit && (
        <SurfaceCard>
          <AdminRoleForm
            name={name}
            setName={(value) => {
              setNoChanges(false);
              setName(value);
            }}
            selected={selected}
            setSelected={(value) => {
              setNoChanges(false);
              setSelected(value);
            }}
            permissions={catalog}
            loading={loading}
            saving={saving}
            disabled={!!pending}
            nameReadOnly={!!role.management?.protected}
            onSubmit={submit}
            onCancel={() => navigate("/admin/roles")}
          />
        </SurfaceCard>
      )}
      <RoleChangeSummary
        open={!unsaved.blocked && !!pending && canEdit && pending.roleId === id}
        changes={pending?.changes ?? null}
        usersCount={pending?.usersCount ?? 0}
        saving={saving}
        onConfirm={() => void confirmSave()}
        onCancel={() => {
          if (!saving) setPending(null);
        }}
      />
    </div>
  );
};
