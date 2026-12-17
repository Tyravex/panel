import type {
  PersonalServiceGroup,
  ServiceOrganizationData,
  ServiceSummary,
} from "@shared/types";

export function moveService(
  data: ServiceOrganizationData,
  serviceId: string,
  groupId: string | null,
  beforeId?: string,
): ServiceOrganizationData {
  const groups = data.groups.map((group) => ({
    ...group,
    serviceIds: group.serviceIds.filter((id) => id !== serviceId),
  }));
  if (groupId)
    groups.find((group) => group.id === groupId)?.serviceIds.push(serviceId);
  const order = data.order.filter((id) => id !== serviceId);
  const index = beforeId ? order.indexOf(beforeId) : -1;
  if (index >= 0) order.splice(index, 0, serviceId);
  else order.push(serviceId);
  return {
    ...data,
    groups,
    order,
    preferences: { ...data.preferences, sort: "manual" },
  };
}
export function orderedServices(
  services: ServiceSummary[],
  data: ServiceOrganizationData,
  language: string,
) {
  const ranks = new Map(data.order.map((id, index) => [id, index]));
  const collator = new Intl.Collator(language, {
    numeric: true,
    sensitivity: "base",
  });
  return [...services].sort((a, b) => {
    const sort = data.preferences.sort;
    const fallback = () =>
      collator.compare(a.name, b.name) || a.id.localeCompare(b.id);
    if (sort === "manual")
      return (
        (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity) ||
        fallback()
      );
    if (sort.startsWith("name-"))
      return (sort === "name-desc" ? -1 : 1) * fallback();
    const result =
      Date.parse(a.createdAt ?? "") - Date.parse(b.createdAt ?? "");
    return (
      (Number.isFinite(result) ? result * (sort === "newest" ? -1 : 1) : 0) ||
      fallback()
    );
  });
}
export function filterServices(
  services: ServiceSummary[],
  data: ServiceOrganizationData,
  search: string,
  userId: number | undefined,
  favorites: readonly string[],
) {
  const text = search.trim().toLocaleLowerCase();
  const pref = data.preferences;
  return services.filter((service) => {
    const owned = service.access?.isOwner ?? service.userId === userId;
    if (
      (pref.ownership === "owned" && !owned) ||
      (pref.ownership === "shared" && owned)
    )
      return false;
    if (pref.favoritesOnly && !favorites.includes(service.id)) return false;
    if (
      (pref.status === "installed" && service.installStatus !== "INSTALLED") ||
      (pref.status === "draft" && service.installStatus !== "DRAFT") ||
      (pref.status === "failed" && service.installStatus !== "FAILED") ||
      (pref.status === "installing" &&
        !["PENDING_INSTALL", "INSTALLING"].includes(service.installStatus))
    )
      return false;
    return (
      !text ||
      [service.name, service.id, service.connectionAddress ?? ""].some(
        (value) => value.toLocaleLowerCase().includes(text),
      )
    );
  });
}
export type ServiceSection = {
  group: PersonalServiceGroup | null;
  services: ServiceSummary[];
};
export function serviceSections(
  services: ServiceSummary[],
  data: ServiceOrganizationData,
): ServiceSection[] {
  const assigned = new Set(data.groups.flatMap((group) => group.serviceIds));
  return [
    ...data.groups.map((group) => ({
      group,
      services: services.filter((service) =>
        group.serviceIds.includes(service.id),
      ),
    })),
    {
      group: null,
      services: services.filter((service) => !assigned.has(service.id)),
    },
  ];
}
/** Use the rendered order as a complete baseline before moving: new services must not jump above a target. */
export function materializeOrder(
  data: ServiceOrganizationData,
  services: readonly ServiceSummary[],
): ServiceOrganizationData {
  const visible = new Set(services.map((service) => service.id));
  return {
    ...data,
    groups: data.groups.map((group) => ({
      ...group,
      serviceIds: group.serviceIds.filter((id) => visible.has(id)),
    })),
    // The full list is already sorted by the selected mode. A move must not revive an older manual order.
    order: services.map((service) => service.id),
  };
}
