import type { ProjectSourceType } from "@shared/types";
import { PROJECT_SOURCE_TYPES } from "@shared/types";
export type { ProjectSourceType } from "@shared/types";
import { useTranslation } from "react-i18next";
import { serviceSelectClass } from "../lib/serviceForm";
export const ProjectSourcePicker = ({
  value,
  onChange,
}: {
  value: ProjectSourceType;
  onChange: (value: ProjectSourceType) => void;
}) => {
  const { t } = useTranslation();
  return (
    <section className="space-y-2 rounded-xl border border-primary/30 p-4 md:col-span-2">
      <label className="block space-y-2">
        <span className="font-semibold">{t("services.sources.title")}</span>
        <select
          className={serviceSelectClass}
          value={value}
          onChange={(event) =>
            onChange(event.target.value as ProjectSourceType)
          }
        >
          {PROJECT_SOURCE_TYPES.map((source) => (
            <option key={source} value={source}>
              {t(`services.sources.${source}`)}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-text-secondary">
        {t(`services.sources.help.${value}`)}
      </p>
    </section>
  );
};
