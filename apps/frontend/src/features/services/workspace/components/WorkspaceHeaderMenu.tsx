import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import {
  Globe,
  MoreHorizontal,
  Settings2,
  SlidersHorizontal,
  Wrench,
  LockKeyhole,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { WorkspacePreferences } from "../preferences/useWorkspacePreferences";
import type { ServiceAccessSummary } from "@shared/types";
import { WorkspaceAppearance } from "./WorkspaceAppearance";

export function WorkspaceHeaderMenu({
  id,
  installed,
  minecraft = false,
  access,
  preferences,
  onChange,
  onReset,
}: {
  id: string;
  installed: boolean;
  minecraft?: boolean;
  access?: ServiceAccessSummary;
  preferences: WorkspacePreferences;
  onChange: (patch: Partial<WorkspacePreferences>) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const [appearance, setAppearance] = useState(false);
  const links = [
    {
      path: "configuration",
      label: "services.configuration.action",
      icon: Settings2,
    },
    { path: "domains", label: "domains.title", icon: Globe },
    ...(installed
      ? [
          {
            path: minecraft ? "version" : "software",
            label: minecraft
              ? "services.minecraftTools.versionTitle"
              : "services.software.title",
            icon: Wrench,
          },
        ]
      : []),
  ];
  const allowed = (link: (typeof links)[number]) =>
    !access ||
    access.isOwner ||
    access.permissions.includes(
      link.path === "software" || link.path === "version"
        ? "service:software:view"
        : link.path === "domains"
          ? "service:domains:view"
          : "service:settings:view",
    );
  const itemClass =
    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-text-primary data-focus:bg-primary/10 data-focus:text-primary";
  return (
    <>
      <Menu>
        <MenuButton
          aria-label={t("services.workspace.moreActions")}
          title={t("services.workspace.moreActions")}
          className="inline-flex items-center justify-center rounded-xl border border-border-subtle bg-surface/80 p-2.5 text-text-secondary hover:text-primary focus-visible:outline focus-visible:outline-primary"
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </MenuButton>
        <MenuItems
          anchor="bottom end"
          className="z-50 mt-2 w-72 rounded-xl border border-border-subtle bg-surface p-1.5 shadow-xl [--anchor-gap:6px] focus:outline-none"
        >
          {links.map((link) => {
            const { path, label, icon: Icon } = link;
            const locked = !allowed(link);
            return (
              <MenuItem key={path} disabled={locked}>
                <Link
                  to={`/services/${id}/${path}`}
                  aria-disabled={locked}
                  title={locked ? t("services.access.menuDenied") : undefined}
                  onClick={(event) => {
                    if (locked) event.preventDefault();
                  }}
                  className={`${itemClass} aria-disabled:cursor-not-allowed aria-disabled:opacity-50`}
                >
                  <Icon size={17} aria-hidden="true" />
                  {t(label)}
                  {locked && (
                    <LockKeyhole
                      size={13}
                      className="ml-auto"
                      aria-hidden="true"
                    />
                  )}
                </Link>
              </MenuItem>
            );
          })}
          <div className="my-1 border-t border-border-subtle" />
          <MenuItem>
            <button
              type="button"
              className={itemClass}
              onClick={() => setAppearance(true)}
            >
              <SlidersHorizontal size={17} aria-hidden="true" />
              {t("services.workspace.appearance.title")}
            </button>
          </MenuItem>
        </MenuItems>
      </Menu>
      <WorkspaceAppearance
        open={appearance}
        onClose={() => setAppearance(false)}
        preferences={preferences}
        onChange={onChange}
        onReset={onReset}
      />
    </>
  );
}
