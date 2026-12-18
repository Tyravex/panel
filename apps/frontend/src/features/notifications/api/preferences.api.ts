import { api } from "@/shared/api/client";
import {
  normalizeNotificationPreferences,
  type NotificationPreferencePatch,
  type ResolvedNotificationPreferences,
  type ServiceNotificationPreferences,
} from "@shared/types";
export type { NotificationPreferences } from "@shared/types";
export async function getNotificationPreferences(
  signal?: AbortSignal,
  administrative = false,
): Promise<ResolvedNotificationPreferences> {
  const { data } = await api.get(
    `/notifications/preferences${administrative ? "/administrative" : ""}`,
    { signal },
  );
  if (typeof data?.showSuccess !== "boolean")
    throw new Error("Invalid notification preferences");
  return normalizeNotificationPreferences(data);
}
export async function saveNotificationPreferences(
  value: boolean | (NotificationPreferencePatch & { expectedVersion?: number }),
  signal?: AbortSignal,
  administrative = false,
): Promise<ResolvedNotificationPreferences> {
  const { data } = await api.patch(
    `/notifications/preferences${administrative ? "/administrative" : ""}`,
    typeof value === "boolean" ? { showSuccess: value } : value,
    { signal },
  );
  if (typeof data?.showSuccess !== "boolean")
    throw new Error("Invalid notification preferences");
  return normalizeNotificationPreferences(data);
}

export async function getServiceNotificationPreferences(
  serviceId: string,
  signal?: AbortSignal,
): Promise<ServiceNotificationPreferences> {
  const { data } = await api.get<ServiceNotificationPreferences>(
    `/services/${encodeURIComponent(serviceId)}/notification-preferences`,
    { signal },
  );
  return { ...data, resolved: normalizeNotificationPreferences(data.resolved) };
}
export async function saveServiceNotificationPreferences(
  serviceId: string,
  value: NotificationPreferencePatch & {
    inherit: boolean;
    expectedVersion: number;
  },
  signal?: AbortSignal,
): Promise<ServiceNotificationPreferences> {
  const { data } = await api.patch<ServiceNotificationPreferences>(
    `/services/${encodeURIComponent(serviceId)}/notification-preferences`,
    value,
    { signal },
  );
  return { ...data, resolved: normalizeNotificationPreferences(data.resolved) };
}
