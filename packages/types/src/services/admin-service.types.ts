import type { AdminEgg, EggManifest } from "../eggs/eggs.types";
import type { ServiceInstallFailureCode } from "./installation/failure-codes";
import type { ProjectSourceType } from "./configuration/service-configuration.types";
import type { ServiceCategory } from "./service-category.types";

export interface AdminService {
  id: string;
  name: string;
  userId: number | null;
  user: { id: number; username: string } | null;
  category: ServiceCategory;
  nodeId: string | null;
  memoryMb: number | null;
  cpuPercent: number | null;
  diskMb: number | null;
  installStatus: string;
  createdAt: string;
  updatedAt: string;
  eggId: string | null;
  egg: AdminEgg | null;
  dockerImage: string | null;
  eggConfiguration?: {
    sourceType?: ProjectSourceType;
    profileId: string | null;
    runtimeVersion: string | null;
    projectRepositoryUrl?: string | null;
    projectRef?: string | null;
    projectCommit?: string | null;
    projectSubdirectory?: string | null;
  } | null;
}

export interface CreateAdminService {
  sourceType?: ProjectSourceType;
  name: string;
  categoryKey: string;
  userId?: number | null;
  nodeId?: string;
  memoryMb?: number;
  cpuPercent?: number;
  diskMb?: number;
  eggId?: string;
  profileId?: string;
  runtimeVersion?: string;
  projectRepositoryUrl?: string;
  projectRef?: string;
  projectSubdirectory?: string;
}

export type UpdateAdminService = Partial<
  Omit<CreateAdminService, "userId" | "nodeId" | "eggId">
> & {
  nodeId?: string | null;
  eggId?: string | null;
  expectedUpdatedAt?: string;
};

export type ServiceEggOption = {
  id: string;
  name: string;
  version: string;
  manifest: EggManifest;
};

export type AdminServiceJob = {
  id: string;
  type: string;
  status: string;
  progress: number;
  createdAt: string;
  canCancel?: boolean;
  errorCode?: ServiceInstallFailureCode | null;
};
