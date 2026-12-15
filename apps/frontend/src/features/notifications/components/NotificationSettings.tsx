import { formStyles } from "@/shared/ui/form/styles";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import {
  getNotificationPreferences,
  saveNotificationPreferences,
} from "../api/preferences.api";
import { useNotificationPreferencesStore } from "../model/notificationPreferences.store";

export function NotificationSettings() {
  const { t } = useTranslation();
  const tr = (key: string) => t(`Navbar.Notifications.${key}`);
  const userId = useAuthStore((s) => s.user?.id),
    version = useAuthStore((s) => s.sessionVersion);
  const query = useQuery({
    queryKey: ["notification-preferences", userId, version],
    queryFn: ({ signal }) => getNotificationPreferences(signal),
    enabled: userId !== undefined,
    retry: false,
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (query.data)
      useNotificationPreferencesStore.setState({
        ownerKey: `${userId}:${version}`,
        showSuccess: query.data.showSuccess,
      });
  }, [query.data, userId, version]);
  const change = async (showSuccess: boolean) => {
    setBusy(true);
    setError("");
    try {
      const result = await saveNotificationPreferences(showSuccess);
      const current = useAuthStore.getState();
      if (current.user?.id !== userId || current.sessionVersion !== version)
        return;
      useNotificationPreferencesStore.setState((state) => ({
        ownerKey: `${userId}:${version}`,
        showSuccess: result.showSuccess,
        revision: state.revision + 1,
      }));
      await query.refetch();
    } catch (reason) {
      setError(getApiErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };
  const settings = useNotificationPreferencesStore();
  return (
    <section className={formStyles.section}>
      <h2 className="text-lg font-semibold">{tr("settingsTitle")}</h2>
      <p className="text-sm text-text-secondary">{tr("settingsDescription")}</p>
      {query.isPending ? (
        <p role="status">{t("common.loading")}</p>
      ) : query.isError ? (
        <div role="alert">
          {tr("loadError")}{" "}
          <button onClick={() => void query.refetch()} className="text-primary">
            {tr("retry")}
          </button>
        </div>
      ) : (
        <label className="flex items-start gap-3 rounded-xl border border-border-subtle p-4">
          <input
            type="checkbox"
            className="mt-1 accent-primary"
            checked={
              settings.ownerKey === `${userId}:${version}`
                ? settings.showSuccess
                : query.data.showSuccess
            }
            disabled={busy}
            onChange={(event) => void change(event.target.checked)}
          />
          <span>
            <span className="block font-medium">{tr("showSuccess")}</span>
            <span className="mt-1 block text-sm text-text-secondary">
              {tr("showSuccessHint")}
            </span>
          </span>
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}
      {busy && (
        <p role="status" className="text-sm text-text-secondary">
          {tr("saving")}
        </p>
      )}
      <Link to="/notifications" className="inline-block text-sm text-primary">
        {tr("historyTitle")}
      </Link>
    </section>
  );
}
