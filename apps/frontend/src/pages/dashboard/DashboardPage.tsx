import { useState } from "react";
import { PendingServiceInvitations } from "@/features/services/members/PendingServiceInvitations";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  Bot,
  Boxes,
  Layers,
  RefreshCw,
  Gamepad2,
  Headphones,
  Settings2,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Link } from "react-router-dom";

import { SERVICE_DASHBOARD_PAGE_SIZE } from "@shared/types";
import { ServiceCard } from "@/features/services/dashboard/components/ServiceCard";
import { useServiceCardMetrics } from "@/features/services/dashboard/hooks/useServiceCardMetrics";
import { ServiceFeedback } from "@/features/services/components/ServiceFeedback";
import { useServiceDashboardData } from "@/features/services/hooks/useServiceDashboardData";
import { useUser } from "@/shared/store/user";
import { usePanelBranding } from "@/shared/branding/branding";
import {
  getServiceKind,
  type ServiceKind,
} from "@/features/services/lib/serviceKind";

type Category = "all" | ServiceKind;

export const DashboardPage = () => {
  const user = useUser((state) => state.user);
  const { panelName } = usePanelBranding();
  const { t } = useTranslation();
  const [activeCategory, setActiveCategory] = useState<Category>("all");
  const [page, setPage] = useState(1);
  const { servicesQuery, services, categoryCounts } = useServiceDashboardData(
    user?.id,
  );

  const categories = [
    {
      id: "all" as const,
      label: t("dashboard.services.all", { defaultValue: "All" }),
      icon: Layers,
      count: services.length,
    },
    {
      id: "game" as const,
      label: t("dashboard.categories.games"),
      icon: Gamepad2,
      count: categoryCounts.game,
    },
    {
      id: "bot" as const,
      label: t("dashboard.categories.bots"),
      icon: Bot,
      count: categoryCounts.bot,
    },
    {
      id: "voice" as const,
      label: t("dashboard.categories.voice"),
      icon: Headphones,
      count: categoryCounts.voice,
    },
    {
      id: "other" as const,
      label: t("dashboard.categories.other"),
      icon: Boxes,
      count: categoryCounts.other,
    },
  ];

  const active = categories.find((item) => item.id === activeCategory)!;
  const pending = servicesQuery.isPending;
  const error = servicesQuery.isError;
  const fetching = servicesQuery.isFetching;

  const visibleServices = services.filter(
    (service) =>
      activeCategory === "all" ||
      getServiceKind(service.category?.key) === activeCategory,
  );

  const pages = Math.max(
    1,
    Math.ceil(visibleServices.length / SERVICE_DASHBOARD_PAGE_SIZE),
  );
  const currentPage = Math.min(page, pages);
  const pageServices = visibleServices.slice(
    (currentPage - 1) * SERVICE_DASHBOARD_PAGE_SIZE,
    currentPage * SERVICE_DASHBOARD_PAGE_SIZE,
  );
  const metrics = useServiceCardMetrics(pageServices, user?.id);
  const byService = new Map(
    (metrics.data ?? []).map((entry) => [entry.serviceId, entry]),
  );
  const refresh = () => {
    void servicesQuery.refetch();
    if (pageServices.some((service) => service.installStatus === "INSTALLED"))
      void metrics.refetch();
  };

  return (
    <div className="space-y-6">
      <PendingServiceInvitations />
      <section className="relative overflow-hidden rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6 lg:p-5">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
          <ShieldCheck size={14} aria-hidden="true" />
          {panelName}
        </div>
        <h1 className="text-2xl font-bold text-text-primary">
          {t("dashboard.welcome", { username: user?.username || "User" })}
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          {t("dashboard.services.description")}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to="/profile"
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white"
          >
            <UserRound size={17} aria-hidden="true" />
            {t("profile.title")}
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
          <Link
            to="/settings"
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2.5 text-sm font-medium"
          >
            <Settings2 size={17} aria-hidden="true" />
            {t("Navbar.ProfileDropdown.settings")}
          </Link>
        </div>
      </section>

      <section className="space-y-5" aria-labelledby="services-heading">
        <div>
          <h2
            id="services-heading"
            className="text-lg font-semibold text-text-primary"
          >
            {t("dashboard.services.title")}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            {t("dashboard.services.subtitle")}
          </p>
        </div>
        <div
          role="tablist"
          aria-label={t("dashboard.services.categoryLabel")}
          className="grid grid-cols-2 gap-3 lg:grid-cols-5"
        >
          {categories.map((category) => {
            const Icon = category.icon;
            const selected = activeCategory === category.id;
            return (
              <button
                key={category.id}
                id={`service-tab-${category.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="service-category-panel"
                onClick={() => {
                  setActiveCategory(category.id);
                  setPage(1);
                }}
                className={`flex min-h-24 flex-col items-start justify-between gap-2 rounded-xl border p-3 text-left transition-colors lg:min-h-20 ${
                  selected
                    ? "border-primary/50 bg-primary/10 text-text-primary"
                    : "border-border-subtle bg-surface text-text-secondary hover:border-primary/30"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <Icon size={20} aria-hidden="true" />
                  <span
                    className="rounded-full border border-border-subtle px-2.5 py-0.5 text-xs font-semibold"
                    aria-label={`${t("dashboard.services.count")}: ${category.count}`}
                  >
                    {pending ? "…" : error ? "—" : category.count}
                  </span>
                </div>
                <span className="text-sm font-semibold">{category.label}</span>
              </button>
            );
          })}
        </div>

        <div
          id="service-category-panel"
          role="tabpanel"
          aria-labelledby={`service-tab-${activeCategory}`}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-text-primary">
                {active.label}
              </h3>
              <p className="mt-1 text-sm text-text-secondary">
                {t(
                  `dashboard.workspace.kinds.${activeCategory === "all" ? "other" : activeCategory}.description`,
                )}
              </p>
            </div>
            <button
              type="button"
              disabled={fetching}
              onClick={refresh}
              className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                aria-hidden="true"
                className={fetching ? "animate-spin" : ""}
              />
              {t("dashboard.services.refresh")}
            </button>
          </div>

          {pending ? (
            <ServiceFeedback
              kind="loading"
              loadingLabel={t("dashboard.services.loading")}
            />
          ) : error ? (
            <ServiceFeedback
              kind="error"
              title={t("dashboard.services.errorTitle")}
              retryLabel={t("dashboard.services.retry")}
              onRetry={refresh}
              retrying={fetching}
            />
          ) : visibleServices.length === 0 ? (
            <ServiceFeedback
              kind="empty"
              description={t("dashboard.services.emptyDescription")}
            />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {pageServices.map((service) => (
                  <ServiceCard
                    key={service.id}
                    service={service}
                    metrics={byService.get(service.id)}
                    loading={metrics.initialLoading}
                    refreshing={metrics.isFetching && !metrics.initialLoading}
                  />
                ))}
              </div>
              {pages > 1 && (
                <nav
                  aria-label={t("dashboard.cards.pagination")}
                  className="flex flex-wrap items-center justify-center gap-4 text-sm"
                >
                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() => setPage(currentPage - 1)}
                    className="rounded-xl border border-border-subtle px-4 py-2 disabled:opacity-40"
                  >
                    {t("common.previous")}
                  </button>
                  <span>
                    {t("dashboard.cards.page", { page: currentPage, pages })}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage === pages}
                    onClick={() => setPage(currentPage + 1)}
                    className="rounded-xl border border-border-subtle px-4 py-2 disabled:opacity-40"
                  >
                    {t("common.next")}
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
};
