import type { ServiceInstallationState } from "../services/service-summary.types";

export interface NodeAssignedService {
  id: string;
  name: string;
  installStatus: ServiceInstallationState;
  egg: { id: string; name: string; version: string } | null;
  connectionAddress: string | null;
  ports: { port: number; protocol: string; primary: boolean }[];
}

export interface NodeServicesPage {
  items: NodeAssignedService[];
  total: number;
  page: number;
  pageSize: number;
}
