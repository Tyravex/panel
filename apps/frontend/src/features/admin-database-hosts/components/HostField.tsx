import { useId, type ReactNode } from "react";
import { InfoTip } from "@/shared/ui/InfoTip";
export function HostField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children(id: string): ReactNode;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1.5 text-xs font-medium">
      <span className="flex items-center justify-between gap-2">
        <label htmlFor={id}>{label}</label>
        {hint && <InfoTip label={label}>{hint}</InfoTip>}
      </span>
      {children(id)}
    </div>
  );
}
