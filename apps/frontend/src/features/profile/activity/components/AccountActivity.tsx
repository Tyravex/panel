import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Activity, Monitor } from "lucide-react";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { FormSection } from "@/shared/ui/form/FormSection";
import { formStyles } from "@/shared/ui/form/styles";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { accountActivity } from "../api/accountActivity.api";
export function AccountActivity() {
  const { t, i18n } = useTranslation();
  const id = useAuthStore((s) => s.user?.id),
    version = useAuthStore((s) => s.sessionVersion);
  const [days, setDays] = useState(30),
    [group, setGroup] = useState("all"),
    [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["account-activity", id, version, days, group, page],
    queryFn: ({ signal }) => accountActivity({ days, group, page }, signal),
    retry: false,
    gcTime: 0,
    enabled: !!id,
  });
  return (
    <FormSection title={t("profile.workspace.activity")}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-2 text-sm">
          <span>{t("profile.account.activity.range")}</span>
          <select
            className={formStyles.input}
            value={days}
            onChange={(e) => {
              setDays(Number(e.target.value));
              setPage(1);
            }}
          >
            {[7, 30, 90, 0].map((value) => (
              <option key={value} value={value}>
                {t(
                  value
                    ? "profile.account.activity.days"
                    : "profile.account.activity.allDates",
                  { count: value },
                )}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-2 text-sm">
          <span>{t("profile.account.activity.group")}</span>
          <select
            className={formStyles.input}
            value={group}
            onChange={(e) => {
              setGroup(e.target.value);
              setPage(1);
            }}
          >
            {["all", "login", "security", "credentials"].map((value) => (
              <option key={value} value={value}>
                {t(`profile.account.activity.groups.${value}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {query.isPending ? (
        <p role="status">{t("common.loading")}</p>
      ) : query.isError ? (
        <p role="alert" className="text-status-danger">
          {t("profile.account.errors.failed")}{" "}
          <button className="text-primary" onClick={() => void query.refetch()}>
            {t("Navbar.Notifications.retry")}
          </button>
        </p>
      ) : (
        <>
          <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
            {query.data.items.map((item) => (
              <li key={item.id} className="flex gap-3 p-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Activity size={17} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium">
                    {t(`profile.account.activity.actions.${item.action}`, {
                      defaultValue: t("profile.account.activity.securityEvent"),
                    })}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {new Date(item.createdAt).toLocaleString(i18n.language)}
                  </p>
                  {(item.ipAddress || item.userAgent) && (
                    <details className="text-xs">
                      <summary className="cursor-pointer text-primary">
                        {t("profile.account.activity.device")}
                      </summary>
                      <div className="mt-2 space-y-2 rounded-lg bg-background p-3">
                        {item.ipAddress && (
                          <p>
                            <PrivateValue value={item.ipAddress} />
                          </p>
                        )}
                        {item.userAgent && (
                          <p className="flex items-start gap-2 break-all text-text-secondary">
                            <Monitor
                              size={14}
                              className="shrink-0"
                              aria-hidden="true"
                            />
                            {item.userAgent}
                          </p>
                        )}
                      </div>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {!query.data.items.length && (
            <p className="p-6 text-center text-text-secondary">
              {t("profile.account.activity.empty")}
            </p>
          )}
        </>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          className={formStyles.secondary}
          disabled={page === 1 || query.isPending}
          onClick={() => setPage(page - 1)}
        >
          {t("common.previous")}
        </button>
        <span className="text-xs text-text-secondary">{page}</span>
        <button
          className={formStyles.secondary}
          disabled={!query.data?.hasMore || query.isPending}
          onClick={() => setPage(page + 1)}
        >
          {t("common.next")}
        </button>
      </div>
    </FormSection>
  );
}
