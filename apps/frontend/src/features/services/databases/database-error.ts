import { isAxiosError } from "axios";
export function serviceDatabaseErrorKey(error: unknown): string {
  const message = isAxiosError<{ message?: string }>(error)
    ? error.response?.data.message
    : undefined;
  if (message === "SERVICE_OWNER_REQUIRED")
    return "serviceDatabases.ownerRequired";
  if (message === "SERVICE_DATABASES_MIGRATION_REQUIRED")
    return "serviceDatabases.migrationRequired";
  return "serviceDatabases.failed";
}
