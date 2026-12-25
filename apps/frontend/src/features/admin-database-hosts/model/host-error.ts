import { isAxiosError } from "axios";
export function databaseHostErrorKey(error: unknown) {
  if (isAxiosError(error)) {
    const code = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (
      typeof code === "string" &&
      [
        "DATABASE_HOST_IN_USE",
        "DATABASE_HOST_LIMIT_BELOW_USAGE",
        "DATABASE_HOST_CONNECTION_FAILED",
        "DATABASE_HOST_NOT_FOUND",
      ].includes(code)
    )
      return `serviceDatabases.adminHosts.errors.${code}`;
    if (error.response?.status === 403)
      return "serviceDatabases.workspace.permissionRequired";
  }
  return "serviceDatabases.failed";
}
