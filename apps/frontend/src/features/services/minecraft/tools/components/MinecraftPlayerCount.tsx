import { Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MinecraftPlayerStatus } from "@shared/types";
import { useMinecraftRead } from "../hooks/useMinecraftTools";
import { useRuntimeFreshness } from "../../../workspace/hooks/useRuntimeFreshness";
import { serviceNumber, serviceDate } from "@/entities/service/lib/serviceFormatting";
export function MinecraftPlayerCount({
  id,
  enabled,
  compact,
}: {
  id: string;
  enabled: boolean;
  compact: boolean;
}) {
  const { t, i18n } = useTranslation(),
    query = useMinecraftRead<MinecraftPlayerStatus>(
      id,
      "status",
      enabled,
      false,
      true,
    );
  const fresh = useRuntimeFreshness(
    query.data?.measuredAt ? Date.parse(query.data.measuredAt) : 0,
    22000,
  );
  const valid =
    query.isSuccess &&
    !query.isError &&
    fresh &&
    query.data.state !== "unavailable" &&
    Number.isSafeInteger(query.data.online);
  return (
    <section
      className={`rounded-2xl border border-emerald-400/20 bg-emerald-400/5 ${compact ? "p-3" : "p-4 xl:p-5"}`}
      aria-label={t("services.minecraftTools.playerCount")}
    >
      <h3 className="flex items-center gap-2 text-sm text-emerald-300">
        <Users size={18} />
        {t("services.minecraftTools.playerCount")}
      </h3>
      <p className="mt-3 text-3xl font-semibold tabular-nums">
        {valid ? serviceNumber(query.data!.online!, i18n.language) : "—"}
        <span className="ml-2 text-lg font-normal text-text-secondary">
          / {query.data?.max ?? "—"}
        </span>
      </p>
      <p className="mt-2 text-xs text-text-secondary">
        {valid
          ? t(`services.minecraftTools.status.${query.data!.state}`)
          : t("services.minecraftTools.status.unavailable")}
      </p>
      {query.data?.measuredAt && (
        <p className="mt-1 text-[11px] text-text-secondary">
          {serviceDate(query.data.measuredAt, i18n.language, true)}
        </p>
      )}
    </section>
  );
}
