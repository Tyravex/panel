import { Users } from "lucide-react";
import type { MinecraftPlayerStatus } from "@shared/types";
import { useTranslation } from "react-i18next";
import { useRuntimeFreshness } from "../../workspace/hooks/useRuntimeFreshness";
import { serviceNumber } from "@/entities/service/lib/serviceFormatting";

export function ServiceCardPlayers({
  players,
  stale,
}: {
  players?: MinecraftPlayerStatus | null;
  stale: boolean;
}) {
  const { t, i18n } = useTranslation();
  const fresh = useRuntimeFreshness(
    players?.measuredAt ? Date.parse(players.measuredAt) : 0,
    22000,
  );
  const valid =
    !stale &&
    fresh &&
    players?.state !== "unavailable" &&
    Number.isSafeInteger(players?.online) &&
    Number.isSafeInteger(players?.max);
  return (
    <div
      className="min-w-0 space-y-1 border-l border-border-subtle pl-4"
      aria-label={t("services.minecraftTools.playerCount")}
    >
      <span className="flex items-center gap-2 text-xs text-emerald-300">
        <Users size={16} aria-hidden="true" />
        {t("dashboard.cards.players")}
      </span>
      <span className="block text-lg font-semibold tabular-nums">
        {valid
          ? `${serviceNumber(players!.online!, i18n.language)} / ${serviceNumber(players!.max!, i18n.language)}`
          : "— / —"}
      </span>
    </div>
  );
}
