/** Public installation diagnostics; never expose arbitrary persisted tool output. */
export const SERVICE_INSTALL_FAILURE_CODES = [
  "SERVICE_INSTALL_FAILED",
  "SERVICE_INSTALL_CONFIGURATION_CHANGED",
  "SERVICE_INSTALL_RECONCILIATION_REQUIRED",
  "SERVICE_INSTALL_VOLUME_NOT_EMPTY",
  "SERVICE_INSTALL_OWNERSHIP_MISMATCH",
  "SERVICE_INSTALL_IMAGE_UNAVAILABLE",
  "SERVICE_INSTALL_PREPARATION_FAILED",
  "SERVICE_INSTALL_DOWNLOAD_FAILED",
  "SERVICE_INSTALL_RUNTIME_FAILED",
  "SERVICE_INSTALL_HELPER_UNAVAILABLE",
  "SERVICE_INSTALL_DOCKER_UNAVAILABLE",
] as const;

export type ServiceInstallFailureCode =
  (typeof SERVICE_INSTALL_FAILURE_CODES)[number];
export function serviceInstallFailureCode(
  value: unknown,
): ServiceInstallFailureCode | null {
  return typeof value === "string" &&
    SERVICE_INSTALL_FAILURE_CODES.includes(value as ServiceInstallFailureCode)
    ? (value as ServiceInstallFailureCode)
    : null;
}

export interface ServiceJobSummary {
  id: string;
  type: string;
  status: string;
  progress: number;
  createdAt: string;
  errorCode: ServiceInstallFailureCode | null;
}
