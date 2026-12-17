import type { ServiceWebLink } from "./presentation";
import type { ServiceCategory } from "./service-category.types";

export type ServiceInstallationState =
  | "DRAFT"
  | "PENDING_INSTALL"
  | "INSTALLING"
  | "INSTALLED"
  | "FAILED";

/** Public hosting contract. Database relations and encrypted configuration stay internal. */
export interface ServiceSummary {
  access?: import("./service-membership.types").ServiceAccessSummary;
  webLinks?: ServiceWebLink[];
  id: string;
  name: string;
  description?: string | null;
  connectionAddress?: string | null;
  /** Public location of the assigned node, available with network read permission. */
  nodeCountry?: string | null;
  userId: number | null;
  categoryId: string;
  category: ServiceCategory;
  installStatus: ServiceInstallationState;
  /** Basic service type, independent of software configuration permissions. */
  isMinecraft?: boolean;
  memoryMb: number | null;
  cpuPercent: number | null;
  diskMb: number | null;
  egg: {
    id: string;
    key: string;
    name: string;
    version: string;
    isEnabled: boolean;
    repository: { id: string; name: string; status: string };
  } | null;
  createdAt: string | null;
  updatedAt: string | null;
}
