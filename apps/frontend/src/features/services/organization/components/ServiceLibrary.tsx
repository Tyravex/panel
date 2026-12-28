import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import {
  SERVICE_DASHBOARD_PAGE_SIZE,
  SERVICE_ORGANIZATION_LIMITS,
  type PersonalServiceGroup,
  type ServiceOrganizationData,
  type ServiceSummary,
} from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { Modal } from "@/shared/ui/dialog/Modal";
import { ServiceCard } from "../../dashboard/components/ServiceCard";
import { useServiceCardMetrics } from "../../dashboard/hooks/useServiceCardMetrics";
import { useServiceFavorites } from "../../favorites/model/serviceFavorites.store";
import { ServiceFeedback } from "../../components/ServiceFeedback";
import { getServiceKind, type ServiceKind } from "@/entities/service/lib/serviceKind";
import { useServiceOrganization } from "../hooks/useServiceOrganization";
import {
  filterServices,
  materializeOrder,
  moveService,
  orderedServices,
  serviceSections,
} from "../model/serviceOrganization";
import { ServiceLibraryToolbar } from "./ServiceLibraryToolbar";
import { ServiceGroupDialog } from "./ServiceGroupDialog";
import { ServiceGroupHeader } from "./ServiceGroupHeader";
import { OrganizeServiceRow } from "./OrganizeServiceRow";

type Props = {
  services: ServiceSummary[];
  userId?: number;
  initialOrganizing?: boolean;
  category?: "all" | ServiceKind;
};
export function ServiceLibrary(props: Props) {
  const session = useAuthStore((state) => state.sessionVersion);
  return (
    <ServiceLibraryContent
      key={`${props.userId}:${session}:${props.initialOrganizing ?? false}`}
      {...props}
    />
  );
}
function ServiceLibraryContent({
  services,
  userId,
  initialOrganizing = false,
  category = "all",
}: Props) {
  const { t, i18n } = useTranslation();
  const organization = useServiceOrganization(userId);
  const { data, query, save, saving } = organization;
  const favorites = useServiceFavorites((state) => state.byUser);
  const [search, setSearch] = useState("");
  const [organizing, setOrganizing] = useState(initialOrganizing);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<PersonalServiceGroup | "new" | null>(
    null,
  );
  const [deleting, setDeleting] = useState<PersonalServiceGroup | null>(null);
  const available = query.isSuccess && !query.isFetching;
  const busy = saving || !available;
  const ordered = orderedServices(
    services,
    data,
    i18n.resolvedLanguage ?? i18n.language,
  );
  const filtered = filterServices(
    ordered.filter(
      (service) =>
        category === "all" || getServiceKind(service.category.key) === category,
    ),
    data,
    search,
    userId,
    favorites[userId ?? 0] ?? [],
  );
  const sections = serviceSections(filtered, data);
  const expanded = sections
    .filter((section) => organizing || !section.group?.collapsed)
    .flatMap((section) => section.services);
  const pages = Math.max(
    1,
    Math.ceil(expanded.length / SERVICE_DASHBOARD_PAGE_SIZE),
  );
  const currentPage = Math.min(page, pages);
  const displayed = expanded.slice(
    (currentPage - 1) * SERVICE_DASHBOARD_PAGE_SIZE,
    currentPage * SERVICE_DASHBOARD_PAGE_SIZE,
  );
  const displayedIds = new Set(displayed.map((service) => service.id));
  // Only cards actually rendered on this page request readings. Organizing and collapsed groups request none.
  const metrics = useServiceCardMetrics(organizing ? [] : displayed, userId);
  const byService = new Map(
    (metrics.data ?? []).map((reading) => [reading.serviceId, reading]),
  );
  const baseline = () => materializeOrder(data, ordered);
  const move = (id: string, group: string | null, before?: string) => {
    if (
      busy ||
      id === before ||
      !services.some((service) => service.id === id) ||
      (group && !data.groups.some((value) => value.id === group))
    )
      return;
    void save(moveService(baseline(), id, group, before));
  };
  const shiftService = (id: string, direction: -1 | 1) => {
    const siblings =
      sections.find((section) =>
        section.services.some((service) => service.id === id),
      )?.services ?? [];
    const neighbor =
      siblings[siblings.findIndex((service) => service.id === id) + direction];
    if (!neighbor || busy) return;
    const next = baseline();
    const left = next.order.indexOf(id),
      right = next.order.indexOf(neighbor.id);
    [next.order[left], next.order[right]] = [
      next.order[right],
      next.order[left],
    ];
    void save({
      ...next,
      preferences: { ...next.preferences, sort: "manual" },
    });
  };
  const shiftGroup = (id: string, before?: string, direction?: -1 | 1) => {
    if (busy) return;
    const groups = [...data.groups],
      index = groups.findIndex((group) => group.id === id);
    const target = direction
      ? index + direction
      : groups.findIndex((group) => group.id === before);
    if (index < 0 || target < 0 || target >= groups.length || index === target)
      return;
    const [group] = groups.splice(index, 1);
    groups.splice(
      direction ? target : groups.findIndex((value) => value.id === before),
      0,
      group,
    );
    void save({ ...data, groups });
  };
  const setPreferences = (
    preferences: ServiceOrganizationData["preferences"],
  ) => {
    setPage(1);
    void save({ ...data, preferences });
  };
  return (
    <div className="space-y-4">
      <ServiceLibraryToolbar
        search={search}
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        preferences={data.preferences}
        onPreferences={setPreferences}
        organizing={organizing}
        onOrganize={() => {
          setOrganizing((value) => !value);
          setPage(1);
        }}
        onNewGroup={() => {
          setOrganizing(true);
          setPage(1);
          setEditing("new");
        }}
        busy={saving}
        available={available}
        canCreate={data.groups.length < SERVICE_ORGANIZATION_LIMITS.groups}
        undo={
          organization.undo
            ? () => {
                void organization.undo?.();
              }
            : undefined
        }
      />
      {query.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-300"
        >
          <p>{t("dashboard.organization.loadFailed")}</p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="rounded-lg border border-border-subtle px-3 py-1.5"
          >
            {t("common.retry")}
          </button>
        </div>
      )}
      {organization.error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 text-sm text-rose-300"
        >
          {t(`dashboard.organization.${organization.error}`)}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
        <span>
          {t("dashboard.organization.results", { count: filtered.length })}
        </span>
        <span role="status" aria-live="polite">
          {t(
            `dashboard.organization.${saving ? "saving" : query.isPending ? "loading" : query.isSuccess ? "saved" : "unavailable"}`,
          )}
        </span>
        <button
          type="button"
          disabled={
            metrics.isFetching ||
            organizing ||
            !displayed.some((service) => service.installStatus === "INSTALLED")
          }
          onClick={() => void metrics.refetch()}
          className="inline-flex items-center gap-1.5 disabled:opacity-40"
        >
          <RefreshCw size={13} />
          {t("dashboard.organization.refreshReadings")}
        </button>
      </div>
      {filtered.length === 0 && (
        <ServiceFeedback
          kind="empty"
          description={t("dashboard.organization.noMatches")}
        />
      )}
      {sections.map(({ group, services: groupServices }, groupIndex) => {
        const cards = groupServices.filter((service) =>
          displayedIds.has(service.id),
        );
        if (
          !organizing &&
          (!groupServices.length || (!group?.collapsed && !cards.length))
        )
          return null;
        return (
          <section
            key={group?.id ?? "ungrouped"}
            aria-label={group?.name ?? t("dashboard.organization.ungrouped")}
            className="space-y-3"
          >
            {(group || data.groups.length > 0 || organizing) && (
              <ServiceGroupHeader
                group={group}
                count={groupServices.length}
                organizing={organizing && available}
                busy={busy}
                first={groupIndex === 0}
                last={groupIndex === data.groups.length - 1}
                toggle={() => {
                  setPage(1);
                  void save(
                    {
                      ...data,
                      groups: data.groups.map((value) =>
                        value.id === group?.id
                          ? { ...value, collapsed: !value.collapsed }
                          : value,
                      ),
                    },
                    false,
                  );
                }}
                edit={() => group && setEditing(group)}
                remove={() => group && setDeleting(group)}
                shift={(direction) =>
                  group && shiftGroup(group.id, undefined, direction)
                }
                moveGroup={(id) => group && shiftGroup(id, group.id)}
                moveService={(id) => move(id, group?.id ?? null)}
              />
            )}
            {(organizing || !group?.collapsed) &&
              (organizing ? (
                <div className="space-y-2">
                  {cards.map((service) => (
                    <OrganizeServiceRow
                      key={service.id}
                      service={service}
                      groups={data.groups}
                      groupId={group?.id ?? null}
                      busy={busy}
                      first={groupServices[0]?.id === service.id}
                      last={
                        groupServices[groupServices.length - 1]?.id ===
                        service.id
                      }
                      move={move}
                      shift={shiftService}
                      drop={(id, before, target) => move(id, target, before)}
                    />
                  ))}
                  {!groupServices.length && (
                    <p className="rounded-xl border border-dashed border-border-subtle p-5 text-center text-xs text-text-secondary">
                      {t("dashboard.organization.emptyGroup")}
                    </p>
                  )}
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {cards.map((service) => (
                    <ServiceCard
                      key={service.id}
                      service={service}
                      metrics={byService.get(service.id)}
                      loading={metrics.initialLoading}
                      refreshing={metrics.isFetching && !metrics.initialLoading}
                    />
                  ))}
                </div>
              ))}
          </section>
        );
      })}
      {pages > 1 && (
        <nav
          aria-label={t("dashboard.cards.pagination")}
          className="flex flex-wrap items-center justify-center gap-3 text-sm"
        >
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}
            className="rounded-xl border border-border-subtle px-3 py-2 disabled:opacity-40"
          >
            {t("common.previous")}
          </button>
          <span>{t("dashboard.cards.page", { page: currentPage, pages })}</span>
          <button
            type="button"
            disabled={currentPage === pages}
            onClick={() => setPage(currentPage + 1)}
            className="rounded-xl border border-border-subtle px-3 py-2 disabled:opacity-40"
          >
            {t("common.next")}
          </button>
        </nav>
      )}
      {editing && (
        <ServiceGroupDialog
          group={editing === "new" ? undefined : editing}
          names={data.groups
            .filter(
              (group) => group.id !== (editing === "new" ? null : editing.id),
            )
            .map((group) => group.name)}
          onClose={() => setEditing(null)}
          onSave={async (value) => {
            const groups =
              editing === "new"
                ? [
                    ...data.groups,
                    { ...value, collapsed: false, serviceIds: [] },
                  ]
                : data.groups.map((group) =>
                    group.id === value.id ? { ...group, ...value } : group,
                  );
            return save({ ...data, groups });
          }}
        />
      )}
      {deleting && (
        <Modal
          open
          busy={saving}
          onClose={() => setDeleting(null)}
          title={t("dashboard.organization.deleteGroup")}
          description={deleting.name}
        >
          <p className="mb-4 text-sm text-text-secondary">
            {t("dashboard.organization.deleteHelp")}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setDeleting(null)}
              className="rounded-xl border border-border-subtle px-3 py-2 text-sm"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                void save({
                  ...data,
                  groups: data.groups.filter(
                    (group) => group.id !== deleting.id,
                  ),
                }).then((saved) => {
                  if (saved) setDeleting(null);
                });
              }}
              className="rounded-xl bg-rose-600 px-3 py-2 text-sm text-white disabled:opacity-40"
            >
              {t("common.confirm")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
