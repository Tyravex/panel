import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { ChevronDown, OctagonX, Play, RotateCw, Square } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ServicePowerAction } from "../../api/services.api";
import {
  visiblePowerActions,
  type ServicePowerState,
} from "../lib/servicePowerState";
import { ServicePowerStatus } from "./ServicePowerStatus";

const icons = { START: Play, STOP: Square, RESTART: RotateCw, KILL: OctagonX };

export function ServicePowerButtons({
  state,
  isDisabled,
  onAction,
  forceStop = false,
  canKill = false,
  inline = false,
  allowed = () => true,
}: {
  state: ServicePowerState;
  isDisabled: (action: ServicePowerAction) => boolean;
  onAction: (action: ServicePowerAction) => void;
  forceStop?: boolean;
  canKill?: boolean;
  inline?: boolean;
  allowed?: (action: ServicePowerAction) => boolean;
}) {
  const { t } = useTranslation();
  const actions = visiblePowerActions(state);
  const showForce = forceStop && state !== "stopped" && allowed("KILL");
  return (
    <div
      className={`flex flex-wrap items-center gap-3 ${inline ? "lg:justify-end" : ""}`}
    >
      <ServicePowerStatus state={state} />
      <div className="flex flex-wrap items-center gap-2">
        {actions.map((action) => {
          const Icon = icons[action];
          const stop = action === "STOP";
          return (
            <div key={action} className="inline-flex">
              <button
                type="button"
                disabled={!allowed(action) || isDisabled(action)}
                title={
                  !allowed(action) ? t("services.access.menuDenied") : undefined
                }
                onClick={() => {
                  if (allowed(action)) onAction(action);
                }}
                className={`inline-flex items-center justify-center gap-2 border px-3 py-2 text-sm font-medium transition focus-visible:outline focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40 ${stop && showForce ? "rounded-l-xl" : "rounded-xl"} ${action === "START" ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20" : stop ? "border-rose-400/25 bg-rose-400/10 text-rose-300 hover:bg-rose-400/20" : "border-border-subtle bg-surface/80 text-text-primary hover:bg-surface"}`}
              >
                <Icon size={14} aria-hidden="true" />
                {t(`adminServices.lifecycle.${action.toLowerCase()}`)}
              </button>
              {stop && showForce && (
                <ForceStopMenu
                  disabled={isDisabled("KILL")}
                  canKill={canKill}
                  onSelect={() => onAction("KILL")}
                />
              )}
            </div>
          );
        })}
        {showForce && !actions.some((action) => action === "STOP") && (
          <ForceStopMenu
            standalone
            disabled={isDisabled("KILL")}
            canKill={canKill}
            onSelect={() => onAction("KILL")}
          />
        )}
      </div>
    </div>
  );
}

function ForceStopMenu({
  disabled,
  canKill,
  onSelect,
  standalone = false,
}: {
  disabled: boolean;
  canKill: boolean;
  onSelect: () => void;
  standalone?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Menu>
      <MenuButton
        aria-label={t("services.power.stopOptions")}
        title={t("services.power.stopOptions")}
        className={`inline-flex items-center justify-center border border-rose-400/25 bg-rose-400/10 px-2 py-2 text-rose-300 hover:bg-rose-400/20 focus-visible:outline focus-visible:outline-primary ${standalone ? "rounded-xl" : "-ml-px rounded-r-xl"}`}
      >
        <ChevronDown size={16} aria-hidden="true" />
      </MenuButton>
      <MenuItems
        anchor="bottom end"
        className="z-50 mt-2 w-72 rounded-xl border border-border-subtle bg-surface p-1.5 shadow-xl [--anchor-gap:6px] focus:outline-none"
      >
        <MenuItem disabled={disabled}>
          <button
            type="button"
            onClick={onSelect}
            disabled={disabled}
            className="flex w-full items-start gap-3 rounded-lg p-3 text-left text-rose-300 data-focus:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <OctagonX
              size={17}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <span>
              <span className="block text-sm font-semibold">
                {t("services.power.kill")}
              </span>
              <span className="mt-1 block text-xs text-text-secondary">
                {t(
                  canKill
                    ? "services.power.killDescription"
                    : "services.power.killUnavailable",
                )}
              </span>
            </span>
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}
