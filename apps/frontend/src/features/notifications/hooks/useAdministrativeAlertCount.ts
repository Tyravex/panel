import { canReadAdministrativeNotifications } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useNotificationStore } from "../model/notifications.store";
import { notificationPermissionKey } from "../lib/notificationIdentity";

/** Read the navbar runtime's confirmed aggregate; never fetch a second notification list. */
export function useAdministrativeAlertCount() {
  const user = useAuthStore((state) => state.user);
  const version = useAuthStore((state) => state.sessionVersion);
  const owner = useNotificationStore((state) => state.ownerKey);
  const summary = useNotificationStore((state) => state.summary);
  const stale = useNotificationStore((state) => state.summaryStale);
  const permissions = useNotificationStore((state) => state.summaryPermissions);
  const allowed = canReadAdministrativeNotifications(user?.permissions);
  const owned =
    user &&
    owner === `${user.id}:${version}` &&
    permissions === notificationPermissionKey(user.permissions);
  return {
    allowed,
    counts: allowed && owned ? (summary?.administrative ?? null) : null,
    stale: !owned || stale,
  };
}
