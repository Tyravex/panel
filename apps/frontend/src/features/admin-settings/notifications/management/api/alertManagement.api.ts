import { api } from "@/shared/api/client";
import { notificationIncidentsApi } from "@/features/notifications/api/incidents.api";
import type {
  AlertManagementState,
  AlertRecipientDirectory,
  AlertManagementConfiguration,
  AlertSimulationResult,
  SystemAlertEvent,
  AlertDeliveryHistory,
  AlertDeliveryFilters,
} from "@shared/types";
const root = "/admin/system/alerts/management";
export const alertManagementApi = {
  deliveries: (params: AlertDeliveryFilters, signal?: AbortSignal) =>
    api
      .get<AlertDeliveryHistory>(`${root}/deliveries`, { params, signal })
      .then((response) => response.data),
  retryDelivery: (id: string, confirmationPassword: string) =>
    api
      .post(`${root}/deliveries/${encodeURIComponent(id)}/retry`, {
        confirmationPassword,
      })
      .then((response) => response.data),
  state: (signal?: AbortSignal) =>
    api
      .get<AlertManagementState>(root, { signal })
      .then((response) => response.data),
  directory: (signal?: AbortSignal) =>
    api
      .get<AlertRecipientDirectory>(`${root}/directory`, { signal })
      .then((response) => response.data),
  simulate: (
    event: SystemAlertEvent,
    resourceId: string,
    management: AlertManagementConfiguration,
    signal?: AbortSignal,
  ) =>
    api
      .post<AlertSimulationResult>(
        `${root}/simulate`,
        { event, resourceId, management },
        { signal },
      )
      .then((response) => response.data),
  acknowledge: notificationIncidentsApi.acknowledge,
};
