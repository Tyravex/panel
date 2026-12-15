import { useId, type ReactNode } from "react";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { useSetupTranslation } from "../../model/useSetupTranslation";

export function SetupField({
  label,
  help,
  children,
}: {
  label: string;
  help?: ReactNode;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  const { t } = useSetupTranslation();
  return (
    <div>
      <div className="flex items-center gap-1.5 text-sm font-medium">
        <label htmlFor={id}>{label}</label>
        {help && (
          <InfoTip label={t("infoAbout", { field: label })}>{help}</InfoTip>
        )}
      </div>
      {children(id)}
    </div>
  );
}
