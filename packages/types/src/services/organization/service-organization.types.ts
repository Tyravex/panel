export const SERVICE_GROUP_COLORS = [
  "violet",
  "blue",
  "cyan",
  "green",
  "amber",
  "red",
  "pink",
  "gray",
] as const;
export const SERVICE_LIBRARY_SORTS = [
  "newest",
  "oldest",
  "name-asc",
  "name-desc",
  "manual",
] as const;
export const SERVICE_LIBRARY_STATUSES = [
  "all",
  "installed",
  "installing",
  "draft",
  "failed",
] as const;
export const SERVICE_LIBRARY_OWNERSHIP = ["all", "owned", "shared"] as const;
export const SERVICE_ORGANIZATION_LIMITS = {
  groups: 50,
  services: 1000,
  name: 60,
} as const;
export type ServiceGroupColor = (typeof SERVICE_GROUP_COLORS)[number];
export interface PersonalServiceGroup {
  id: string;
  name: string;
  color: ServiceGroupColor;
  collapsed: boolean;
  serviceIds: string[];
}
/** Personal presentation metadata only. It never grants access to the referenced services. */
export interface ServiceOrganizationData {
  groups: PersonalServiceGroup[];
  order: string[];
  preferences: {
    sort: (typeof SERVICE_LIBRARY_SORTS)[number];
    status: (typeof SERVICE_LIBRARY_STATUSES)[number];
    ownership: (typeof SERVICE_LIBRARY_OWNERSHIP)[number];
    favoritesOnly: boolean;
  };
}
export interface ServiceOrganizationSnapshot {
  revision: number;
  data: ServiceOrganizationData;
}
export type SaveServiceOrganizationInput = ServiceOrganizationSnapshot;
export function defaultServiceOrganization(): ServiceOrganizationSnapshot {
  return {
    revision: 0,
    data: {
      groups: [],
      order: [],
      preferences: {
        sort: "newest",
        status: "all",
        ownership: "all",
        favoritesOnly: false,
      },
    },
  };
}
