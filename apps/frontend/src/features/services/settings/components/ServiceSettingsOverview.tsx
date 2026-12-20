import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  settingsPath,
  settingsSections,
  settingsAccessSection,
} from "../settingsNavigation";
import { useContext } from "react";
import { ServiceAccessContext } from "../../access/ServiceAccessContext";
import { canUseServiceSection } from "../../workspace/navigation/sectionPermission";
export function ServiceSettingsOverview({
  id,
  minecraft = false,
}: {
  id: string;
  minecraft?: boolean;
}) {
  const { t } = useTranslation();
  const service = useContext(ServiceAccessContext);
  const allowed = (section: import("../settingsNavigation").SettingsSection) =>
    !service || canUseServiceSection(service, settingsAccessSection(section));
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {settingsSections
        .filter(
          (section) =>
            section.id !== "general" &&
            !(
              /^tyravex\.minecraft\.proxy\./.test(service?.egg?.key ?? "") &&
              ["environment", "software"].includes(section.id)
            ),
        )
        .map(({ id: section, icon: Icon }) => (
          <section
            key={section}
            className="flex flex-col rounded-2xl border border-border-subtle bg-surface p-5"
          >
            <Icon
              size={23}
              className={
                section === "advanced" ? "text-amber-300" : "text-primary"
              }
            />
            <h2 className="mt-3 font-semibold">
              {t(
                section === "software" && minecraft
                  ? "services.minecraftTools.versionTitle"
                  : `services.settings.sections.${section}.title`,
              )}
            </h2>
            <p className="mb-5 mt-2 flex-1 text-sm leading-6 text-text-secondary">
              {t(
                section === "software" && minecraft
                  ? "services.minecraftTools.versionHelp"
                  : `services.settings.sections.${section}.help`,
              )}
            </p>
            <Link
              to={settingsPath(id, section, minecraft)}
              aria-disabled={!allowed(section)}
              title={
                !allowed(section) ? t("services.access.menuDenied") : undefined
              }
              onClick={(event) => {
                if (!allowed(section)) event.preventDefault();
              }}
              className="inline-flex items-center gap-2 self-start rounded-xl border border-border-subtle px-3 py-2 text-sm text-primary aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            >
              {t("services.settings.edit")}
              <ArrowUpRight size={15} />
            </Link>
          </section>
        ))}
    </div>
  );
}
