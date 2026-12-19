import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Layers, LockKeyhole } from "lucide-react";
import { serviceSectionIcons } from "../service-workspace.config";
import { useTranslation } from "react-i18next";
import type { WorkspaceProfile } from "../profiles/workspaceProfiles";
import type { ServiceSection } from "../service-workspace.types";
import { workspaceNavigationGroups } from "../navigation/navigationGroups";

export function ServiceWorkspaceNavigation({
  profile,
  section,
  onSelect,
  orientation,
  advanced,
  compact,
  allowed,
}: {
  profile: WorkspaceProfile;
  section: ServiceSection;
  onSelect: (section: ServiceSection) => void;
  orientation: "side" | "top";
  advanced: boolean;
  compact: boolean;
  allowed?: (section: ServiceSection) => boolean;
}) {
  const { t } = useTranslation(),
    uid = useId();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    if (orientation !== "top") return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setExpanded({});
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [orientation]);
  const groups = workspaceNavigationGroups(profile, advanced);
  const item = (id: ServiceSection) => {
    const Icon = serviceSectionIcons[id] ?? Layers,
      unavailable = profile.upcoming.includes(id),
      denied = !!allowed && !allowed(id);
    return (
      <button
        key={id}
        type="button"
        disabled={unavailable}
        aria-disabled={denied || unavailable}
        aria-description={denied ? t("services.access.menuDenied") : undefined}
        onClick={() => {
          if (denied || unavailable) return;
          onSelect(id);
          if (orientation === "top") setExpanded({});
        }}
        aria-current={section === id ? "page" : undefined}
        title={
          denied
            ? t("services.access.menuDenied")
            : unavailable
              ? t("services.workspace.upcoming")
              : undefined
        }
        className={`flex w-full items-center gap-2 rounded-xl px-3 text-left text-sm ${compact ? "py-2" : "py-3"} ${denied ? "cursor-not-allowed text-text-secondary opacity-50" : section === id ? "bg-primary/15 font-semibold text-primary" : "text-text-secondary hover:bg-white/5 hover:text-text-primary"} disabled:cursor-not-allowed disabled:opacity-40`}
      >
        <Icon size={17} />
        {t(
          id === "software" && profile.id === "minecraft"
            ? "services.minecraftTools.versionTitle"
            : id === "minecraft-extensions"
              ? `services.minecraftExtensions.titles.${profile.variant === "plugins" ? "plugin" : "mod"}`
              : id === "minecraft-modpacks"
                ? "services.minecraftExtensions.titles.modpack"
                : `dashboard.workspace.tabs.${id}`,
        )}
        {denied && (
          <LockKeyhole
            size={13}
            className="ml-auto shrink-0"
            aria-hidden="true"
          />
        )}
        {unavailable && !denied && (
          <span className="ml-auto text-[10px]">
            {t("services.workspace.soon")}
          </span>
        )}
      </button>
    );
  };
  return (
    <nav
      ref={root}
      aria-label={t("dashboard.workspace.navigation")}
      data-orientation={orientation}
      className="min-w-0 rounded-2xl border border-border-subtle bg-surface p-2"
    >
      <div
        className={
          orientation === "side"
            ? "space-y-1"
            : "flex flex-wrap items-start gap-1"
        }
      >
        <div className={orientation === "top" ? "w-auto" : ""}>
          {item("overview")}
        </div>
        {groups.map((group) => {
          const open =
            expanded[group.id] ??
            (orientation === "side" &&
              (group.id === "minecraft" ||
                group.id === "data" ||
                group.sections.includes(section)));
          return (
            <div
              key={group.id}
              className="relative min-w-0"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.currentTarget
                    .querySelector<HTMLButtonElement>("button")
                    ?.focus();
                  setExpanded((previous) => ({
                    ...previous,
                    [group.id]: false,
                  }));
                }
              }}
            >
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`${uid}-${group.id}`}
                onClick={() =>
                  setExpanded((previous) => ({
                    ...(orientation === "top" ? {} : previous),
                    [group.id]: !open,
                  }))
                }
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-3 text-left text-xs font-semibold ${group.sections.includes(section) ? "text-primary" : "text-text-secondary"} hover:bg-white/5`}
              >
                <span>
                  {t(`services.workspace.navigationGroups.${group.id}`)}
                </span>
                <ChevronDown size={14} className={open ? "rotate-180" : ""} />
              </button>
              {open && (
                <div
                  id={`${uid}-${group.id}`}
                  className={
                    orientation === "top"
                      ? "absolute left-0 top-full z-40 mt-2 min-w-60 rounded-xl border border-border-subtle bg-surface p-2 shadow-xl"
                      : "ml-2 space-y-1 border-l border-border-subtle pl-1"
                  }
                >
                  {group.sections.map(item)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </nav>
  );
}
