import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Star } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { getUserServices } from "@/features/services/api/services.api";
import { useAuthStore } from "@/app/store/auth.store";
import { useServiceFavorites } from "@/features/services/favorites/model/serviceFavorites.store";
import { resolveWorkspaceProfile } from "@/features/services/workspace/profiles/workspaceProfiles";
import { ServiceIdentityIcon } from "@/features/services/identity/ServiceIdentityIcon";
import { useServiceCardsArtwork } from "@/features/artwork/hooks/useServiceCardsArtwork";
import { useServiceCardMetrics } from "@/features/services/dashboard/hooks/useServiceCardMetrics";
import { hasServicePermission } from "@/features/services/workspace/navigation/sectionPermission";

const empty: string[] = [];
export function FavoriteServices({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const ids = useServiceFavorites((state) =>
    userId ? (state.byUser[userId] ?? empty) : empty,
  );
  const [open, setOpen] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const {
    data = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["user-services", userId],
    queryFn: getUserServices,
    staleTime: 30_000,
    enabled: !!userId && ids.length > 0,
  });
  const favorites = useMemo(
    () =>
      ids.flatMap((id) => {
        const service = data.find((row) => row.id === id);
        return service ? [service] : [];
      }),
    [data, ids],
  );
  const visible = showAll ? favorites : favorites.slice(0, 5);
  const artwork = useServiceCardsArtwork();
  const readings = useServiceCardMetrics(visible, userId);
  return (
    <section className="border-t border-border-subtle pt-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-text-secondary hover:bg-white/5"
      >
        <Star size={14} aria-hidden="true" />
        <span className="flex-1">{t("sidebar.favorites.title")}</span>
        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
      </button>
      {open && (
        <div className="space-y-1">
          {isLoading && (
            <p className="px-3 py-2 text-xs text-text-secondary">
              {t("sidebar.favorites.loading")}
            </p>
          )}
          {isError && (
            <p role="alert" className="px-3 py-2 text-xs text-status-danger">
              {t("sidebar.favorites.error")}
            </p>
          )}
          {!isLoading && !isError && favorites.length === 0 && (
            <p className="px-3 py-2 text-xs text-text-secondary">
              {t("sidebar.favorites.empty")}
            </p>
          )}
          {visible.map((service) => {
            const profile = resolveWorkspaceProfile(
              service.category.key,
              service.egg?.key,
              undefined,
              service.isMinecraft,
            );
            return (
              <NavLink
                key={service.id}
                to={`/services/${encodeURIComponent(service.id)}`}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${isActive ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-white/5 hover:text-text-primary"}`
                }
              >
                <ServiceIdentityIcon
                  id={service.id}
                  profile={profile}
                  installed={
                    service.installStatus === "INSTALLED" &&
                    hasServicePermission(service, "service:appearance:view")
                  }
                  running={
                    readings.data?.find((row) => row.serviceId === service.id)
                      ?.running ?? undefined
                  }
                  assetId={
                    hasServicePermission(service, "service:appearance:view")
                      ? artwork.data?.[service.id]?.effective?.iconAssetId
                      : undefined
                  }
                  minecraftIcon={
                    hasServicePermission(service, "service:appearance:view")
                      ? readings.data?.find(
                          (row) => row.serviceId === service.id,
                        )?.minecraft?.icon
                      : undefined
                  }
                  className="size-8 rounded-lg bg-primary/10"
                  iconSize={17}
                />
                <span className="min-w-0 flex-1 truncate">{service.name}</span>
              </NavLink>
            );
          })}
          {favorites.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="px-3 py-2 text-xs text-primary"
            >
              {showAll
                ? t("sidebar.favorites.showLess")
                : t("sidebar.favorites.showAll", { count: favorites.length })}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
