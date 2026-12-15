import type { ReactNode } from "react";
import { FormSection } from "@/shared/ui/form/FormSection";
import { formStyles } from "@/shared/ui/form/styles";
export const securityInput = formStyles.input;
export const securityButton = formStyles.secondary;
export function SecurityCard({
  title,
  children,
  embedded = false,
  aside,
}: {
  title: string;
  children: ReactNode;
  embedded?: boolean;
  aside?: ReactNode;
}) {
  if (embedded)
    return (
      <div className="space-y-3 border-t border-border-subtle/70 pt-4">
        <h3 className="text-sm font-medium">{title}</h3>
        {children}
      </div>
    );
  return (
    <FormSection title={title} aside={aside}>
      {children}
    </FormSection>
  );
}
