import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Footer } from "@/widgets/footer";
import { formStyles } from "@/shared/ui/form/styles";

/** Keep unexpected rendering/chunk failures usable without exposing internal stack traces. */
export function RouteErrorPage() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen flex-col bg-background text-text-primary">
      <main className="flex flex-1 items-center justify-center p-4">
        <section className="w-full max-w-lg space-y-4 rounded-2xl border border-border-subtle bg-surface p-6">
          <h1 role="alert" className="text-lg font-semibold">
            {t("common.error")}
          </h1>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={formStyles.primary}
              onClick={() => window.location.reload()}
            >
              {t("common.retry")}
            </button>
            <Link
              to="/dashboard"
              reloadDocument
              className={formStyles.secondary}
            >
              {t("sidebar.userNavigation.overview")}
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
