/** Stable authorization fingerprint for account-owned notification snapshots. */
export const notificationPermissionKey = (
  permissions: readonly string[] = [],
) => [...permissions].sort().join("|");
