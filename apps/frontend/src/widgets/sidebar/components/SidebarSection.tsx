import { ChevronDown, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { SidebarSection as Section } from "../config/navigation";
import { SidebarNavItem } from "./SidebarNavItem";
import { navigationStyles } from "@/shared/ui/navigation/styles";
import { SidebarGroups } from "./SidebarGroups";

type Props = {
  section: Section;
  open: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
};
export function SidebarSection({ section, open, onToggle, onNavigate }: Props) {
  const { t } = useTranslation();
  const Icon = section.icon;
  if (!section.items.length) return null;
  return (
    <section className={navigationStyles.section}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`sidebar-${section.id}`}
        onClick={onToggle}
        className={navigationStyles.sectionTrigger}
      >
        <Icon size={15} className="shrink-0" aria-hidden="true" />
        <span className="flex-1">
          {t(`sidebar.sections.${section.id}`, { defaultValue: section.label })}
        </span>
        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
      </button>
      {open && (
        <SidebarGroups items={section.items}>
          <div
            id={`sidebar-${section.id}`}
            className="ml-3 mt-1 flex flex-col gap-1 border-l border-border-subtle/50 pl-1"
          >
            {section.items.map((item) => (
              <SidebarNavItem
                key={item.path ?? item.label}
                item={item}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </SidebarGroups>
      )}
    </section>
  );
}
