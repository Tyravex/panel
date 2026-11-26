import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import axios from "axios";
import { api } from "@/shared/api/client";
export function MaintenanceBanner() {
  const { t, i18n } = useTranslation();
  const query = useQuery({
    queryKey: ["public-maintenance"],
    queryFn: ({ signal }) =>
      axios
        .get<{
          active: boolean;
          mode: string;
          messagePl: string;
          messageEn: string;
          endsAt: string | null;
        }>(`${api.defaults.baseURL}/maintenance`, { signal })
        .then((response) => response.data),
    staleTime: 15000,
    refetchInterval: 30000,
    retry: false,
  });
  const data = query.data;
  if (!data?.active) return null;
  const message = i18n.language.startsWith("pl")
    ? data.messagePl || data.messageEn
    : data.messageEn || data.messagePl;
  return (
    <aside
      role="status"
      className="mb-5 space-y-2 rounded-xl border border-status-warning/40 bg-status-warning/10 p-4 text-sm"
    >
      <p className="font-semibold">
        {t(`adminSettings.configuration.modes.${data.mode}`)}
      </p>
      <p className="whitespace-pre-wrap">
        {message || t("adminSettings.configuration.maintenanceDefault")}
      </p>
      {data.endsAt && (
        <p className="text-xs">
          {t("adminSettings.configuration.ends", {
            time: new Date(data.endsAt).toLocaleString(i18n.language),
          })}
        </p>
      )}
    </aside>
  );
}
