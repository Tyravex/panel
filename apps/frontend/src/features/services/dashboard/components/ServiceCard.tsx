import { ServiceAccessContext } from "../../access/ServiceAccessContext";
import { hasServicePermission } from "../../workspace/navigation/sectionPermission";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { ServiceSummary } from "@shared/types";
import { ServiceCardArtwork } from "@/features/artwork/ServiceCardArtwork";
import { ServiceStatus } from "../../components/ServiceStatus";
import { resolveWorkspaceProfile } from "../../workspace/profiles/workspaceProfiles";
import { useServiceCardState } from "../hooks/useServiceCardState";
import type { ServiceCardReading } from "../lib/cardReadings";
import { ServiceCardState } from "./ServiceCardState";
import { ServiceDescriptionDialog } from "../../description/ServiceDescriptionDialog";
import { ServiceCardMenu } from "./ServiceCardMenu";
import { ServiceCardIcon } from "./ServiceCardIcon";
import { ServiceCardPlayers } from "./ServiceCardPlayers";
import { serviceDate } from "@/entities/service/lib/serviceFormatting";
import { ServiceCardResources } from "./ServiceCardResources";
import { ServiceCardAddress } from "./ServiceCardAddress";
import { ServiceCardFavorite } from "./ServiceCardFavorite";
import { ServiceCardUptime } from "./ServiceCardUptime";
import { ServiceCardLinks } from "./ServiceCardLinks";
import { ServiceCardLocationFlag } from "./ServiceCardLocationFlag";
import { ServiceLinksDialog } from "../../presentation/ServiceLinksDialog";

export function ServiceCard({
  service,
  metrics,
  stale = false,
  loading = false,
  refreshing = false,
}: {
  service: ServiceSummary;
  metrics?: ServiceCardReading;
  stale?: boolean;
  loading?: boolean;
  refreshing?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [editingLinks, setEditingLinks] = useState(false);
  const profile = resolveWorkspaceProfile(
    service.category.key,
    service.egg?.key,
    metrics?.minecraft
      ? {
          family: "minecraft",
          engine: "custom",
          management: "CUSTOM",
          detection: "UNKNOWN",
        }
      : undefined,
    service.isMinecraft,
  );
  const canResources = hasServicePermission(service, "service:resources:view");
  const canNetwork = hasServicePermission(service, "service:network:view");
  const canPlayers = hasServicePermission(
    service,
    "service:minecraft:players:view",
  );
  const canAppearance = hasServicePermission(
    service,
    "service:appearance:view",
  );
  const canSettings = hasServicePermission(service, "service:settings:view");
  const canEdit = hasServicePermission(service, "service:settings:update");
  const Icon = profile.icon;
  const minecraft = profile.id === "minecraft" || !!metrics?.minecraft;
  const {
    state,
    running,
    resourcesFresh: fresh,
    operation,
  } = useServiceCardState(metrics, stale);
  return (
    <ServiceAccessContext.Provider value={service}>
      <article className="group relative isolate flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border-subtle bg-gradient-to-b from-surface to-[#101420] shadow-sm transition-colors hover:border-primary/60 focus-within:border-primary/60">
        <Link
          to={`/services/${service.id}`}
          aria-label={t("dashboard.cards.open", { name: service.name })}
          className="absolute inset-0 z-0 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        ></Link>
        <header className="pointer-events-none relative h-[208px] shrink-0 overflow-hidden border-b border-white/5 bg-gradient-to-br from-primary/20 via-slate-900 to-slate-950 px-4 pb-4 pt-3 lg:h-[184px]">
          <Icon
            size={76}
            aria-hidden="true"
            className="absolute right-8 top-8 text-primary/15"
          />
          {canAppearance && <ServiceCardArtwork serviceId={service.id} />}
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/15 via-slate-950/35 to-[#101420]" />
          <div className="relative flex min-h-9 items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <ServiceCardLocationFlag
                country={canNetwork ? service.nodeCountry : null}
              />
              {service.installStatus !== "INSTALLED" && (
                <ServiceStatus
                  kind="installation"
                  status={service.installStatus}
                />
              )}
              {service.installStatus === "INSTALLED" && (
                <ServiceCardState
                  state={state}
                  checking={loading && state === "unknown" && !operation}
                  refreshing={refreshing}
                />
              )}
            </div>
            <div className="pointer-events-auto relative z-10 flex shrink-0 gap-2">
              <ServiceCardFavorite id={service.id} name={service.name} />
              {(!service.access ||
                service.access.isOwner ||
                service.access.permissions.includes(
                  "service:settings:update",
                )) && (
                <ServiceCardMenu
                  id={service.id}
                  name={service.name}
                  onEdit={() => setEditing(true)}
                  onEditLinks={() => setEditingLinks(true)}
                />
              )}
            </div>
          </div>
          <div className="relative mt-8 flex items-start gap-3">
            <ServiceCardIcon
              id={service.id}
              profile={profile}
              installed={canAppearance && service.installStatus === "INSTALLED"}
              running={running}
              minecraftIcon={metrics?.minecraft?.icon}
            />
            <div className="min-w-0 flex-1">
              <h4
                title={service.name}
                className="line-clamp-2 break-words text-lg font-semibold leading-6 text-white"
              >
                {service.name}
              </h4>
              <p className="mt-1 truncate text-xs font-medium text-slate-300">
                {minecraft
                  ? t("dashboard.cards.minecraftJava")
                  : t(`services.workspace.profiles.${profile.id}.title`)}
              </p>
            </div>
          </div>
          <div className="relative mt-3 min-h-10 text-sm leading-5">
            {canSettings && service.description ? (
              <p className="line-clamp-2 whitespace-pre-wrap break-words text-slate-300">
                {service.description}
              </p>
            ) : canEdit ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="pointer-events-auto relative z-10 text-left text-xs font-medium text-primary hover:underline focus-visible:outline focus-visible:outline-primary"
              >
                {t("dashboard.cards.addDescription")}
              </button>
            ) : null}
          </div>
        </header>
        <div className="pointer-events-none relative flex flex-1 flex-col px-5 pb-5">
          <div
            className={`grid gap-3 border-b border-border-subtle py-4 ${minecraft && canPlayers && canResources ? "grid-cols-2" : "grid-cols-1"}`}
          >
            {canResources && (
              <ServiceCardUptime
                metrics={running === true ? metrics : undefined}
                state={state}
              />
            )}
            {minecraft && canPlayers && (
              <ServiceCardPlayers
                players={metrics?.minecraft?.players}
                stale={stale}
              />
            )}
          </div>
          {canNetwork && (
            <div className="space-y-3 py-4">
              <ServiceCardLinks links={service.webLinks} />
              {(service.connectionAddress ||
                profile.id === "minecraft" ||
                profile.id === "game") && (
                <ServiceCardAddress
                  address={service.connectionAddress}
                  context={{ id: service.id, name: service.name }}
                />
              )}
            </div>
          )}
          {canResources && (
            <div className="mt-auto space-y-3">
              <ServiceCardResources
                service={service}
                metrics={fresh ? metrics : undefined}
              />
              <p className="text-[11px] leading-4 text-text-secondary">
                {fresh && metrics?.measuredAt
                  ? t("dashboard.cards.measuredAt", {
                      time: serviceDate(
                        metrics.measuredAt,
                        i18n.language,
                        true,
                      ),
                    })
                  : t(
                      metrics?.availability === "not-installed" ||
                        service.installStatus !== "INSTALLED"
                        ? "dashboard.cards.notInstalled"
                        : metrics?.availability === "agent-offline"
                          ? "dashboard.cards.agentOffline"
                          : "dashboard.cards.noMetrics",
                    )}
              </p>
            </div>
          )}
        </div>
        {editing && canEdit && (
          <ServiceDescriptionDialog
            service={service}
            onClose={() => setEditing(false)}
          />
        )}
        {editingLinks && canEdit && (
          <ServiceLinksDialog
            id={service.id}
            onClose={() => setEditingLinks(false)}
          />
        )}
      </article>
    </ServiceAccessContext.Provider>
  );
}
