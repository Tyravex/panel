import { useId, type ReactNode } from "react";
import { formStyles } from "./styles";

export function FormSection({
  title,
  description,
  aside,
  children,
  id,
}: {
  title: string;
  description?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  const heading = useId();
  return (
    <section
      id={id}
      aria-labelledby={heading}
      className={`${formStyles.section} scroll-mt-20`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 id={heading} className="text-base font-semibold">
            {title}
          </h2>
          {description && (
            <p className="max-w-3xl text-sm leading-6 text-text-secondary">
              {description}
            </p>
          )}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}
