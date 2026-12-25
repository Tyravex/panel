import { isAxiosError } from "axios";
export function serviceDatabaseErrorKey(error: unknown): string {
  const message = isAxiosError<{ message?: string }>(error)
    ? error.response?.data.message
    : undefined;
  if (message === "SERVICE_OWNER_REQUIRED")
    return "serviceDatabases.ownerRequired";
  if (message === "SERVICE_DATABASES_MIGRATION_REQUIRED")
    return "serviceDatabases.migrationRequired";
  if (message === "DATABASE_WORKSPACE_MIGRATION_REQUIRED")
    return "serviceDatabases.migrationRequired";
  // Only known public error codes may select a translation key.
  if (
    typeof message === "string" &&
    [
      "DATABASE_INPUT_INVALID",
      "DATABASE_ACCOUNT_REQUIRED",
      "DATABASE_OPERATION_ACTIVE",
      "DATABASE_BACKUP_LIMIT",
      "DATABASE_STORAGE_LIMIT",
      "DATABASE_TOOL_UNAVAILABLE",
      "DATABASE_CONFIRMATION_REQUIRED",
      "DATABASE_ENGINE_MISMATCH",
      "DATABASE_IMPORT_LIMIT",
      "DATABASE_ARCHIVE_LIMIT",
      "DATABASE_ARCHIVE_INVALID",
      "DATABASE_BROWSE_FAILED",
      "DATABASE_EXPORT_FAILED",
      "DATABASE_RESTORE_FAILED",
      "DATABASE_OUTCOME_UNKNOWN",
      "DATABASE_SCHEDULE_SKIPPED",
      "DATABASE_OPERATION_FAILED",
      "DATABASE_BUSY",
      "DATABASE_LIMIT_BELOW_USAGE",
      "DATABASE_BACKUP_NOT_FOUND",
      "DATABASE_RESULT_TOO_LARGE",
      "DATABASE_BACKUPS_PRESENT",
    ].includes(message)
  )
    return `serviceDatabases.workspace.errors.${message}`;
  return "serviceDatabases.failed";
}
