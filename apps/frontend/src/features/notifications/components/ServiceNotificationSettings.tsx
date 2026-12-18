import { NotificationPreferenceEditor } from "./NotificationPreferenceEditor";

/** Personal delivery choices never require permission to change the service configuration. */
export function ServiceNotificationSettings({
  serviceId,
}: {
  serviceId: string;
}) {
  return <NotificationPreferenceEditor serviceId={serviceId} />;
}
