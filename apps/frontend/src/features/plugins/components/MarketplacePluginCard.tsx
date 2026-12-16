import type { ReactNode } from "react";
import {
  Bell,
  Box,
  CreditCard,
  Languages,
  Palette,
  Plug,
  ShieldCheck,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { usePluginManagementTranslation } from "../i18n/pluginManagement";
import {
  marketplaceTones,
  type MarketplaceState,
} from "../marketplace/marketplaceState";

export const marketplaceButton =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-xs font-medium transition hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40";
export const marketplacePrimaryButton = `${marketplaceButton} border-primary/30 bg-primary text-white hover:bg-primary/85`;
const icons = {
  language: Languages,
  theme: Palette,
  integration: Plug,
  billing: CreditCard,
  notification: Bell,
};
const toneClasses = {
  success: "border-status-success/25 bg-status-success/10 text-status-success",
  warning: "border-status-warning/25 bg-status-warning/10 text-status-warning",
  danger: "border-status-danger/25 bg-status-danger/10 text-status-danger",
  neutral: "border-border-subtle bg-surface-elevated text-text-secondary",
};

export function MarketplacePluginCard({
  id,
  name,
  description,
  type,
  version,
  official,
  state,
  compatibility,
  details,
  children,
  note,
}: {
  id: string;
  name: string;
  description: string;
  type: string;
  version: string | null;
  official: boolean;
  state: MarketplaceState;
  compatibility: { compatible: boolean; legacy: boolean; description: string };
  details: ReactNode;
  children: ReactNode;
  note?: ReactNode;
}) {
  const { t } = useTranslation();
  const { t: cardT } = usePluginManagementTranslation();
  const Icon = icons[type.toLowerCase() as keyof typeof icons] ?? Box;
  return (
    <article
      aria-label={name}
      className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface transition-colors hover:border-primary/40"
    >
      <div className="flex-1 space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-text-secondary">
            {official && <ShieldCheck size={13} aria-hidden="true" />}
            {cardT(official ? "marketplaceOfficial" : "marketplaceCommunity")}
          </span>
          <span
            role="status"
            className={`rounded-full border px-2 py-0.5 font-medium ${toneClasses[marketplaceTones[state]]}`}
          >
            {cardT(`marketplaceState_${state}`)}
          </span>
        </div>
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Icon size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h4 className="break-words text-sm font-semibold text-text-primary">
              {name}
            </h4>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-secondary">
              <span>
                {t(`adminPlugins.types.${type.toUpperCase()}`, {
                  defaultValue: type,
                })}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {version ? `v${version}` : cardT("versionUnknown")}
              </span>
            </div>
          </div>
        </div>
        <p className="break-words text-xs leading-5 text-text-secondary">
          {description || cardT("marketplaceNoDescription")}
        </p>
        <div className="flex items-center gap-1.5 text-[11px] text-text-secondary">
          <span
            className={`size-1.5 rounded-full ${compatibility.legacy ? "bg-status-warning" : compatibility.compatible ? "bg-status-success" : "bg-status-danger"}`}
            aria-hidden="true"
          />
          <span>
            {cardT(
              compatibility.legacy
                ? "marketplaceCompatibilityUnknown"
                : compatibility.compatible
                  ? "marketplaceCompatible"
                  : "marketplaceIncompatible",
            )}
          </span>
          <InfoTip label={cardT("marketplaceCompatibilityInfo")}>
            {compatibility.description}
          </InfoTip>
        </div>
        {note && (
          <p className="text-xs leading-5 text-status-warning">{note}</p>
        )}
        <details className="rounded-lg border border-border-subtle bg-background/40 text-xs">
          <summary className="cursor-pointer rounded-lg px-3 py-2 text-text-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            {cardT("marketplaceDetails")}
          </summary>
          <div className="space-y-2 border-t border-border-subtle p-3 text-text-secondary">
            <p className="break-all font-mono text-[11px]">{id}</p>
            {details}
          </div>
        </details>
      </div>
      <footer className="mt-auto flex flex-wrap items-center gap-2 border-t border-border-subtle bg-background/25 px-4 py-3">
        {children}
      </footer>
    </article>
  );
}
