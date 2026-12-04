import { useContext, type ReactNode } from "react";
import { ServiceAccessContext } from "../access/ServiceAccessContext";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { WorkspaceService } from "../workspace/service-workspace.types";
import { ServiceWorkspacePageShell } from "../workspace/layout/ServiceWorkspacePageShell";
import {
  settingsPath,
  settingsAccessSection,
  settingsSections,
  type SettingsSection,
} from "./settingsNavigation";
import { useServiceDetails } from "../hooks/useServiceDetails";
import { resolveWorkspaceProfile } from "../workspace/profiles/workspaceProfiles";
import { canUseServiceSection } from "../workspace/navigation/sectionPermission";
import { LockKeyhole } from "lucide-react";
export function ServiceSettingsShell({
  id,
  section,
  service,
  children,
}: {
  id: string;
  section: SettingsSection;
  service?: WorkspaceService;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const query = useServiceDetails(service ? undefined : id);
  const inherited = useContext(ServiceAccessContext);
  const context = inherited?.id === id ? inherited : (service ?? query.service);
  const minecraft =
    resolveWorkspaceProfile(
      context?.category?.key,
      context?.egg?.key,
      undefined,
      context?.isMinecraft,
    ).id === "minecraft";
  return (
    <ServiceWorkspacePageShell
      id={id}
      service={service}
      section={settingsAccessSection(section)}
    >
      <nav
        aria-label={t("services.settings.title")}
        className="flex flex-wrap gap-2 rounded-2xl border border-border-subtle bg-surface p-2"
      >
        {settingsSections.map(({ id: value, icon: Icon }) => (
          <Link
            key={value}
            to={settingsPath(id, value, minecraft)}
            aria-current={section === value ? "page" : undefined}
            aria-disabled={
              context
                ? !canUseServiceSection(context, settingsAccessSection(value))
                : true
            }
            title={
              context &&
              canUseServiceSection(context, settingsAccessSection(value))
                ? undefined
                : t("services.access.menuDenied")
            }
            onClick={(event) => {
              if (
                !context ||
                !canUseServiceSection(context, settingsAccessSection(value))
              )
                event.preventDefault();
            }}
            className={
              "inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium aria-disabled:cursor-not-allowed aria-disabled:opacity-50 " +
              (section === value
                ? "bg-primary/15 text-primary"
                : "text-text-secondary hover:bg-white/5")
            }
          >
            <Icon size={16} />
            {context &&
              !canUseServiceSection(context, settingsAccessSection(value)) && (
                <LockKeyhole size={13} aria-hidden="true" />
              )}
            {t(
              value === "software" && minecraft
                ? "services.minecraftTools.versionTitle"
                : `services.settings.sections.${value}.title`,
            )}
          </Link>
        ))}
      </nav>
      {children}
    </ServiceWorkspacePageShell>
  );
}
