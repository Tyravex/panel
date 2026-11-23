import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Boxes, Users, Network, Library, Blocks, ListTodo } from "lucide-react";
import type { OverviewData } from "./overview.api";
export function OverviewMetrics({ data }: { data: OverviewData }) {
  const { t, i18n } = useTranslation();
  const cards = [
    {
      key: "services",
      value: data.services?.reduce((sum, item) => sum + item._count, 0),
      href: "/admin/services",
      icon: Boxes,
      detail: t("appearance.overview.installationSeparate"),
    },
    { key: "users", value: data.users, href: "/admin/users", icon: Users },
    {
      key: "nodes",
      value: data.nodes?.length,
      href: "/admin/nodes",
      icon: Network,
      detail: t("appearance.overview.onlineNodes", {
        count:
          data.nodes?.filter((node) => node.status === "ONLINE").length ?? 0,
      }),
    },
    {
      key: "eggs",
      value: data.eggs?.reduce((sum, item) => sum + item._count, 0),
      href: "/admin/eggs",
      icon: Library,
      detail: t("appearance.overview.availableEggs", {
        count:
          data.eggs
            ?.filter(
              (item) => item.isEnabled,
            )
            .reduce((sum, item) => sum + item._count, 0) ?? 0,
      }),
    },
    {
      key: "plugins",
      value: data.plugins?.reduce((sum, item) => sum + item._count, 0),
      href: "/admin/plugins",
      icon: Blocks,
    },
    {
      key: "jobs",
      value: data.activeJobs,
      href: "/admin/services?activeJobs=1",
      icon: ListTodo,
    },
  ].filter((card) => card.value !== null && card.value !== undefined);
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map(({ key, value, href, icon: Icon, detail }) => (
        <Link
          key={key}
          to={href}
          className="rounded-2xl border border-border-subtle bg-surface p-5 transition hover:border-primary/60 hover:bg-surface-elevated"
        >
          <div className="mb-4 flex items-center justify-between">
            <span className="rounded-2xl bg-primary/15 p-3 text-primary">
              <Icon size={24} />
            </span>
            <span className="text-4xl font-semibold tabular-nums">
              {value?.toLocaleString(i18n.language)}
            </span>
          </div>
          <h2 className="font-semibold">{t(`appearance.overview.${key}`)}</h2>
          {detail && (
            <p className="mt-1 text-xs text-text-secondary">{detail}</p>
          )}
        </Link>
      ))}
    </div>
  );
}
