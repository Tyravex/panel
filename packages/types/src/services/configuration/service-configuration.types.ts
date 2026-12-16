import type { EggCatalogOptions } from "../../eggs/egg-catalog.types";
import type { ServiceAccessSummary } from "../service-membership.types";
import type { ServiceCategory } from "../service-category.types";

/** Shared by API validators and the picker; changing a mode requires support in both applications. */
export const PROJECT_SOURCE_TYPES = ["FILES", "APPLICATION", "GIT"] as const;
export type ProjectSourceType = (typeof PROJECT_SOURCE_TYPES)[number];

export interface OwnerServiceConfiguration {
  description?: string | null;
  access?: ServiceAccessSummary;
  id: string;
  name: string;
  installStatus: string;
  updatedAt: string;
  editable: boolean;
  dockerImage?: string | null;
  category: ServiceCategory;
  node?: { id: string; name: string } | null;
  memoryMb?: number | null;
  cpuPercent?: number | null;
  diskMb?: number | null;
  egg?: {
    id: string;
    key: string;
    name: string;
    version: string;
    catalog: EggCatalogOptions | null;
  } | null;
  eggConfiguration?: {
    sourceType?: ProjectSourceType;
    profileId: string | null;
    runtimeVersion: string | null;
    projectRepositoryUrl: string | null;
    projectRef: string | null;
    projectCommit: string | null;
    projectSubdirectory: string | null;
  } | null;
}

export interface OwnerConfigurationInput {
  /** Optimistic concurrency revision from the last read; stale forms must not overwrite newer configuration. */
  expectedUpdatedAt: string;
  sourceType?: ProjectSourceType;
  eggId?: string;
  profileId?: string;
  runtimeVersion?: string;
  projectRepositoryUrl?: string;
  projectRef?: string;
  projectSubdirectory?: string;
}

export interface ServiceCompatibility {
  ready: boolean;
  contractVersion: number;
  blockers: string[];
  missingVariables: string[];
}
