import { Suspense, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** Keep the navigation mounted while a route downloads its own module. */
export function RouteContent({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Suspense
      fallback={
        <div role="status" className="py-8 text-sm text-text-secondary">
          {t("common.loading")}
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
