import { api } from "@/shared/api/client";
export const notificationIncidentsApi = {
  acknowledge: (
    id: string,
    acknowledged: boolean,
    expectedVersion: number,
    note?: string,
  ) =>
    api
      .patch(
        `/admin/system/alerts/management/incidents/${encodeURIComponent(id)}/acknowledgement`,
        { acknowledged, expectedVersion, ...(note ? { note } : {}) },
      )
      .then((response) => response.data),
};
