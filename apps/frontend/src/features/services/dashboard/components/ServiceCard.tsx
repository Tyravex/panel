import { Bot, Boxes, Gamepad2, Headphones } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { ServiceCardMetrics, ServiceSummary } from "@shared/types";
import { ServiceCardArtwork } from "@/features/artwork/ServiceCardArtwork";
import { ServiceStatus } from "../../components/ServiceStatus";
import { getServiceKind } from "../../lib/serviceKind";
import { serviceDate } from "../../lib/serviceFormatting";
import { ServiceCardResources } from "./ServiceCardResources";
import { ServiceCardAddress } from "./ServiceCardAddress";

export function ServiceCard({
  service,
  metrics,
  stale = false,
}: {
  service: ServiceSummary;
  metrics?: ServiceCardMetrics;
  stale?: boolean;
}) {
  const { t, i18n } = useTranslation(),
    kind = getServiceKind(service.category.key);
  const Icon =
    kind === "bot"
      ? Bot
      : kind === "game"
        ? Gamepad2
        : kind === "voice"
          ? Headphones
          : Boxes;
  const fresh = !stale && metrics?.availability === "available";
  const status =
    fresh && metrics.running !== null
      ? metrics.running
        ? "online"
        : "offline"
      : undefined;
  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface transition-colors hover:border-primary/50">
      <Link
        to={`/services/${service.id}`}
        className="flex flex-1 flex-col focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      >
        <div className="relative flex aspect-[2.67/1] items-center justify-center bg-gradient-to-br from-primary/20 via-slate-900 to-slate-950">
          <Icon size={40} aria-hidden="true" className="text-primary/60" />
          <ServiceCardArtwork serviceId={service.id} />
          <div className="absolute left-3 top-3">
            <ServiceStatus kind="installation" status={service.installStatus} />
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h4 className="min-w-0 flex-1 break-words font-semibold text-text-primary">
              {service.name}
            </h4>
            {service.installStatus === "INSTALLED" && (
              <ServiceStatus kind="runtime" status={status} />
            )}
          </div>
          <p className="text-xs text-text-secondary">{service.category.name}</p>
          <p className="line-clamp-2 min-h-10 whitespace-pre-wrap break-words text-sm leading-5 text-text-secondary">
            {service.description || t("dashboard.cards.noDescription")}
          </p>
          <div className="mt-auto space-y-3">
            <ServiceCardResources
              service={service}
              metrics={fresh ? metrics : undefined}
            />
            <p className="text-[11px] leading-4 text-text-secondary">
              {fresh && metrics.measuredAt
                ? t("dashboard.cards.measuredAt", {
                    time: serviceDate(metrics.measuredAt, i18n.language, true),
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
        </div>
      </Link>
      <ServiceCardAddress address={service.connectionAddress} />
    </article>
  );
}
