import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useSetupTranslation } from "../../model/useSetupTranslation";
import { SetupField } from "./SetupField";
import { setupField } from "../setupStyles";

export function SetupPasswordField({
  label,
  value,
  onChange,
  help,
  invalid = false,
  describedBy,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [visible, setVisible] = useState(false);
  const { t } = useSetupTranslation();
  return (
    <SetupField label={label} help={help}>
      {(id) => (
        <div className="relative">
          <input
            id={id}
            type={visible ? "text" : "password"}
            required
            maxLength={128}
            autoComplete="new-password"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={`${setupField} pr-12 ${invalid ? "border-red-500/60" : ""}`}
          />
          <button
            type="button"
            aria-label={`${t(visible ? "hidePassword" : "showPassword")}: ${label}`}
            aria-controls={id}
            aria-pressed={visible}
            onClick={() => setVisible((previous) => !previous)}
            className="absolute inset-y-0 right-1 mt-2 rounded-lg px-3 text-text-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            {visible ? (
              <EyeOff size={17} aria-hidden="true" />
            ) : (
              <Eye size={17} aria-hidden="true" />
            )}
          </button>
        </div>
      )}
    </SetupField>
  );
}
