import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Eye, Loader2, Pencil, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { defaultRoleSettingsPath } from "../../../config/settingsNavigation";
import { getDefaultRoleApi } from "../api/defaultRole.api";

export function DefaultRoleOverview() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user),
    version = useAuthStore((state) => state.sessionVersion);
  const canManage = user?.permissions.includes("settings:manage") === true;
  const query = useQuery({
    queryKey: ["default-role-overview", user?.id, version],
    queryFn: ({ signal }) =>
      getDefaultRoleApi(signal).then((response) => response.data),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const ActionIcon = canManage ? Pencil : Eye;
  return (
    <section className="rounded-2xl border border-border-subtle bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex min-w-0 items-start gap-4">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/15 text-primary">
            <ShieldCheck size={27} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">
              {t("adminSettings.defaultRoleTitle")}
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              {t("adminSettings.defaultRoleDescription")}
            </p>
          </div>
        </div>
        {query.data && (
          <Link
            to={defaultRoleSettingsPath}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
          >
            <ActionIcon size={16} aria-hidden="true" />
            {t(
              canManage
                ? "adminSettings.defaultRoleOverview.edit"
                : "adminSettings.defaultRoleOverview.details",
            )}
          </Link>
        )}
      </div>
      {query.isPending ? (
        <p
          role="status"
          className="mt-5 flex items-center gap-2 text-sm text-text-secondary"
        >
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          {t("adminSettings.loading")}
        </p>
      ) : query.isError ? (
        <div
          role="alert"
          className="mt-5 flex flex-wrap items-center gap-3 text-sm text-status-danger"
        >
          <p>{t("adminSettings.defaultRoleLoadError")}</p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="rounded-lg border border-border-subtle px-3 py-2 text-text-primary"
          >
            {t("common.refresh")}
          </button>
        </div>
      ) : (
        <div className="mt-5 space-y-3 rounded-xl border border-border-subtle bg-background p-4">
          <p className="text-sm text-text-secondary">
            {t("adminSettings.defaultRoleCurrent")}{" "}
            <span className="font-semibold text-text-primary">
              {query.data.name}
            </span>
          </p>
          <p className="text-xs leading-5 text-text-secondary">
            {t("adminSettings.defaultRoleOverview.hint")}
          </p>
        </div>
      )}
    </section>
  );
}
