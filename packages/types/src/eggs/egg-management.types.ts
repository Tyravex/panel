import type { EggLibraryItem, EggRepository } from "./eggs.types";

/** Repository-scoped local definitions used to mark Marketplace entries. */
export interface EggRepositoryDefinition {
  id: string;
  key: string;
  name: string;
  version: string;
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED";
  isEnabled: boolean;
  _count: { services: number };
}

export const EGG_TAG_COLORS = [
  "violet",
  "blue",
  "cyan",
  "green",
  "amber",
  "rose",
  "slate",
] as const;
export type EggTagColor = (typeof EGG_TAG_COLORS)[number];
export interface EggTag {
  id: string;
  name: string;
  color: EggTagColor;
  system: boolean;
  ownerId: number | null;
}
export interface EggCatalogItem extends EggLibraryItem {
  versionCount?: number;
  category: string;
  repository: Pick<EggRepository, "id" | "name" | "isOfficial"> & {
    archivedAt: string | null;
    status?: "ENABLED" | "DISABLED";
  };
  latestVersion: string | null;
  tags: EggTag[];
  serviceCount: number;
}
export interface OfficialEggSettings {
  enabled: boolean;
  intervalHours: number;
  repositories: {
    id: string;
    name: string;
    status: string;
    lastCheckedAt: string | null;
    lastSyncAt: string | null;
    lastSyncError: string | null;
  }[];
}

export interface EggServiceUpdateResult {
  updated: number;
  skipped: {
    serviceId: string;
    reason:
      | "INSTALLATION_REQUIRES_REVIEW"
      | "SERVICE_OPERATION_ACTIVE"
      | "CONFIGURATION_REQUIRES_REVIEW";
  }[];
}

export interface EggPage {
  items: EggCatalogItem[];
  pagination: {
    page: number;
    totalPages: number;
    total: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface EggVersionReference {
  id: string;
  name: string;
  version: string;
}

export interface EggVersionState {
  id: string;
  version: string;
  approvalStatus: string;
  isEnabled: boolean;
}

export interface EggRepositorySyncResult {
  imported: number;
  skipped: number;
}
